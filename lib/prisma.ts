import { PrismaClient } from '@prisma/client'

function buildDatabaseUrl(): string | undefined {
  const rawUrl = process.env.DATABASE_URL
  if (!rawUrl) return undefined

  try {
    const url = new URL(rawUrl)
    const isPooledNeon = url.hostname.includes('neon.tech') || url.hostname.includes('-pooler')
    if (isPooledNeon) {
      if (!url.searchParams.has('pgbouncer')) url.searchParams.set('pgbouncer', 'true')
      if (!url.searchParams.has('connect_timeout')) url.searchParams.set('connect_timeout', '15')
      if (!url.searchParams.has('pool_timeout')) url.searchParams.set('pool_timeout', '20')
      if (!url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit', '5')
    }
    return url.toString()
  } catch {
    return rawUrl
  }
}

function isTransientConnectionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '')
  const code = (err as any)?.code
  return (
    code === 'P1001' ||
    code === 'P1017' ||
    msg.includes('kind: Closed') ||
    msg.includes('Server has closed the connection') ||
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes("Can't reach database server") ||
    msg.includes('ECONNRESET')
  )
}

function createPrismaClient() {
  const dbUrl = buildDatabaseUrl()
  const baseClient = new PrismaClient({
    ...(dbUrl ? { datasources: { db: { url: dbUrl } } } : {}),
    log: [{ level: 'error', emit: 'event' }],
  })

  baseClient.$on('error', (e) => {
    if (isTransientConnectionError(e.message)) return
    console.error('[Prisma Error]', e.message)
  })

  return baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          let lastError: unknown
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              return await query(args)
            } catch (err) {
              lastError = err
              if (!isTransientConnectionError(err) || attempt === 2) {
                throw err
              }
              try {
                await baseClient.$disconnect()
              } catch {
                // ignore disconnect errors
              }
              await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)))
              try {
                await baseClient.$connect()
              } catch {
                // ignore connect errors; next query attempt will retry
              }
            }
          }
          throw lastError
        },
      },
    },
  })
}

export type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>

const PRISMA_CLIENT_VERSION = 2
const globalForPrisma = globalThis as unknown as {
  prisma?: ExtendedPrismaClient
  prismaVersion?: number
}

export const prisma: ExtendedPrismaClient =
  globalForPrisma.prisma && globalForPrisma.prismaVersion === PRISMA_CLIENT_VERSION
    ? globalForPrisma.prisma
    : createPrismaClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
  globalForPrisma.prismaVersion = PRISMA_CLIENT_VERSION
}

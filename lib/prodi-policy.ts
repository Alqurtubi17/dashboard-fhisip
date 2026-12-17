import { prisma } from './prisma'
import { OFFICIAL_PRODI_LIST } from './prodi-codes'

export async function ensureProdiPolicies() {
  const existing = await prisma.prodiPolicy.findMany()
  const existingMap = new Map(existing.map((p) => [p.prodiCode, p]))

  const missing = OFFICIAL_PRODI_LIST.filter((p) => !existingMap.has(p.officialCode))
  if (missing.length > 0) {
    await prisma.prodiPolicy.createMany({
      data: missing.map((p) => ({
        prodiCode: p.officialCode,
        prodiName: p.name,
        minSks: 144,
        minIpk: 3.0,
        maxSemIpk: 7,
      })),
      skipDuplicates: true,
    })
  }

  return prisma.prodiPolicy.findMany({
    orderBy: { prodiCode: 'asc' },
  })
}

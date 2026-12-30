import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { createAuditLog } from '@/lib/audit'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const pageParam = searchParams.get('page')
    const search = searchParams.get('search')?.trim() || ''

    const where: any = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
            { targetUrl: { contains: search, mode: 'insensitive' } },
            { provider: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}

    if (pageParam) {
      const page = Math.max(1, parseInt(pageParam, 10) || 1)
      const limit = Math.min(100, Math.max(5, parseInt(searchParams.get('limit') || '10', 10) || 10))
      const [total, items] = await Promise.all([
        prisma.apiConfig.count({ where }),
        prisma.apiConfig.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            provider: {
              select: { id: true, name: true, loginUrl: true, status: true, cachedToken: true, tokenExpiresAt: true },
            },
          },
        }),
      ])

      return NextResponse.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      })
    }

    const configs = await prisma.apiConfig.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        provider: {
          select: { id: true, name: true, loginUrl: true, status: true, cachedToken: true, tokenExpiresAt: true },
        },
      },
    })
    return NextResponse.json(configs)
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { code, name, targetUrl, method, graphqlQuery, providerId } = body

    if (!code || !name || !targetUrl) {
      return NextResponse.json(
        { error: 'Kode API, Nama, dan Target URL wajib diisi' },
        { status: 400 }
      )
    }

    const cleanGql = graphqlQuery ? graphqlQuery.split(/variables\s*:\s*(?:\|-)?/)[0].trim() : null

    const config = await prisma.apiConfig.create({
      data: {
        code: code.toUpperCase().trim(),
        name,
        targetUrl,
        method: method || 'POST',
        graphqlQuery: cleanGql,
        providerId: providerId || null,
      },
    })

    await createAuditLog(`TAMBAH_CONFIG_API: ${config.name} [${config.code}]`, req)

    return NextResponse.json(config, { status: 201 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

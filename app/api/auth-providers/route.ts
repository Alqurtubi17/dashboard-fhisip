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
            { loginUrl: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}

    if (pageParam) {
      const page = Math.max(1, parseInt(pageParam, 10) || 1)
      const limit = Math.min(100, Math.max(5, parseInt(searchParams.get('limit') || '10', 10) || 10))
      const [total, items] = await Promise.all([
        prisma.externalAuthProvider.count({ where }),
        prisma.externalAuthProvider.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            _count: { select: { apiConfigs: true } },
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

    const providers = await prisma.externalAuthProvider.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { apiConfigs: true } },
      },
    })
    return NextResponse.json(providers)
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { name, loginUrl, authPayloadJson, tokenResponseKey, contentType, graphqlQuery, headerName, headerPrefix } = body

    if (!name || !loginUrl || !authPayloadJson) {
      return NextResponse.json(
        { error: 'Nama, URL Login, dan Payload Auth wajib diisi' },
        { status: 400 }
      )
    }

    const provider = await prisma.externalAuthProvider.create({
      data: {
        name,
        loginUrl,
        authPayloadJson,
        tokenResponseKey: tokenResponseKey || 'access_token',
        contentType: contentType || 'application/json',
        graphqlQuery: graphqlQuery || null,
        headerName: headerName || 'Authorization',
        headerPrefix: headerPrefix ?? 'Bearer ',
      },
    })

    await createAuditLog(`TAMBAH_PENYEDIA_API: ${provider.name}`, req)

    return NextResponse.json(provider, { status: 201 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

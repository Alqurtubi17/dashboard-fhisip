import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const pageParam = searchParams.get('page')
  const search = searchParams.get('search')?.trim() || ''

  const where: any = search
    ? {
        OR: [
          { action: { contains: search, mode: 'insensitive' } },
          { ip: { contains: search, mode: 'insensitive' } },
          { user: { name: { contains: search, mode: 'insensitive' } } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
        ],
      }
    : {}

  if (pageParam) {
    const page = Math.max(1, parseInt(pageParam, 10) || 1)
    const limit = Math.min(100, Math.max(5, parseInt(searchParams.get('limit') || '10', 10) || 10))
    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: { select: { name: true } },
            },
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

  const logs = await prisma.auditLog.findMany({
    where,
    take: 100,
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: { select: { name: true } },
        },
      },
    },
  })
  return NextResponse.json(logs)
}

export async function DELETE() {
  try {
    await prisma.auditLog.deleteMany({})
    return NextResponse.json({ success: true, message: 'Semua catatan audit log berhasil di-reset' })
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Gagal mereset audit log' }, { status: 500 })
  }
}


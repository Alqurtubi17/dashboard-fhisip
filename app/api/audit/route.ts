import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const pageParam = searchParams.get('page')
  const search = searchParams.get('search')?.trim() || ''
  const startDate = searchParams.get('startDate')?.trim() || ''
  const endDate = searchParams.get('endDate')?.trim() || ''
  const isExport = searchParams.get('export') === 'true'

  const andConditions: any[] = []

  if (search) {
    andConditions.push({
      OR: [
        { action: { contains: search, mode: 'insensitive' } },
        { ip: { contains: search, mode: 'insensitive' } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
      ],
    })
  }

  if (startDate || endDate) {
    const createdAtFilter: any = {}
    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      createdAtFilter.gte = new Date(`${startDate}T00:00:00.000+07:00`)
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      createdAtFilter.lte = new Date(`${endDate}T23:59:59.999+07:00`)
    }
    if (Object.keys(createdAtFilter).length > 0) {
      andConditions.push({ createdAt: createdAtFilter })
    }
  }

  const where = andConditions.length > 0 ? { AND: andConditions } : {}

  if (isExport) {
    const items = await prisma.auditLog.findMany({
      where,
      take: 5000,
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
    return NextResponse.json({ items })
  }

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
    return NextResponse.json({ success: true, message: 'Semua catatan aktivitas berhasil dibersihkan' })
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Gagal membersihkan catatan aktivitas' }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { createAuditLog } from '@/lib/audit'
import { resolveProdiInfo } from '@/lib/prodi-codes'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(100, Math.max(5, parseInt(searchParams.get('limit') || '10', 10)))
    const search = searchParams.get('search')?.trim() || ''
    const verifiedFilter = searchParams.get('verified')?.trim() || 'ALL' // 'ALL' | 'VERIFIED' | 'UNVERIFIED'

    const andConditions: any[] = []

    if (verifiedFilter === 'VERIFIED') {
      andConditions.push({ isVerified: true })
    } else if (verifiedFilter === 'UNVERIFIED') {
      andConditions.push({ isVerified: false })
    }

    if (search) {
      andConditions.push({
        OR: [
          { nim: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { prodi: { contains: search, mode: 'insensitive' } },
          { prodiCode: { contains: search, mode: 'insensitive' } },
        ],
      })
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {}

    const [total, items, totalRegistered, totalVerified, totalUnverified] = await Promise.all([
      prisma.portalMahasiswa.count({ where }),
      prisma.portalMahasiswa.findMany({
        where,
        select: {
          nim: true,
          name: true,
          prodi: true,
          prodiCode: true,
          email: true,
          password: true,
          isVerified: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ lastLoginAt: 'desc' }, { updatedAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.portalMahasiswa.count(),
      prisma.portalMahasiswa.count({
        where: { isVerified: true },
      }),
      prisma.portalMahasiswa.count({
        where: { isVerified: false },
      }),
    ])

    const nims = items.map((m) => m.nim)
    const pengajuanCounts =
      nims.length > 0
        ? await prisma.pengajuanPengguguran.groupBy({
            by: ['nim'],
            where: { nim: { in: nims } },
            _count: { _all: true },
          })
        : []
    const countMap = new Map(pengajuanCounts.map((c) => [c.nim, c._count._all]))

    const sanitizedItems = items.map((m) => ({
      nim: m.nim,
      name: m.name,
      prodi: m.prodi,
      prodiCode: m.prodiCode,
      semester: 1,
      status: 'Aktif',
      email: m.email,
      hasPassword: Boolean(m.password),
      isVerified: m.isVerified,
      emailVerifiedAt: m.emailVerifiedAt,
      lastLoginAt: m.lastLoginAt,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      pengajuanCount: countMap.get(m.nim) || 0,
    }))

    return NextResponse.json({
      success: true,
      data: sanitizedItems,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        totalRegistered,
        totalVerified,
        totalUnverified,
      },
    })
  } catch (error) {
    console.error('Error fetching student portal accounts:', error)
    return NextResponse.json({ error: 'Gagal memuat data akun mahasiswa' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid' }, { status: 400 })
    }

    const nim = String(body.nim || '').trim()
    const name = String(body.name || '').trim()
    const email = String(body.email || '').trim().toLowerCase()
    const password = String(body.password || '').trim()
    const prodiCode = String(body.prodiCode || 'FSIH').trim()
    const isVerified = body.isVerified !== false

    if (!nim || !password) {
      return NextResponse.json({ error: 'NIM dan Password wajib diisi' }, { status: 400 })
    }

    if (password.length < 6) {
      return NextResponse.json({ error: 'Password minimal 6 karakter' }, { status: 400 })
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    const existing = await prisma.portalMahasiswa.findUnique({ where: { nim } })

    if (existing) {
      return NextResponse.json(
        { error: 'Akun portal untuk NIM ini sudah terdaftar. Gunakan tombol Edit untuk mengubah password.' },
        { status: 409 }
      )
    }

    const pInfo = resolveProdiInfo(prodiCode)
    const finalEmail = email || `${nim}@ecampus.ut.ac.id`
    const finalName = name || `Mahasiswa ${nim}`
    const finalProdi = pInfo?.name || 'S1 Ilmu Hukum'
    const finalProdiCode = pInfo?.officialCode || 'FSIH'

    const created = await prisma.portalMahasiswa.create({
      data: {
        nim,
        name: finalName,
        email: finalEmail,
        password: hashedPassword,
        prodi: finalProdi,
        prodiCode: finalProdiCode,
        kurikulum: '2024',
        isVerified,
        emailVerifiedAt: isVerified ? new Date() : null,
      },
    })

    await prisma.mahasiswa.upsert({
      where: { nim },
      update: {},
      create: {
        nim,
        name: finalName,
        prodi: finalProdi,
        prodiCode: finalProdiCode,
        semester: 1,
        status: 'Aktif',
        kurikulum: '2024',
      },
    })

    await createAuditLog(`TAMBAH_AKUN_MAHASISWA: ${created.nim} (${created.name})`, req)

    return NextResponse.json(
      {
        success: true,
        message: `Akun portal mahasiswa ${created.nim} berhasil dibuat.`,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Error creating student account:', error)
    return NextResponse.json({ error: 'Gagal membuat akun mahasiswa' }, { status: 500 })
  }
}

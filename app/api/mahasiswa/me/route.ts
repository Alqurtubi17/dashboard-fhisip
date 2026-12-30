import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyStudentToken, STUDENT_COOKIE } from '@/lib/auth'
import { evaluatePeriodTimeline } from '@/lib/pengguguran-utils'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { ensureProdiPolicies } from '@/lib/prodi-policy'
import { getStudentSrsSuratDefaults } from '@/lib/srs-student-lookup'

export const dynamic = 'force-dynamic'

async function getAuthenticatedStudent(req: Request) {
  let nim = req.headers.get('x-student-nim')
  if (!nim) {
    try {
      const cookieStore = cookies()
      const token = cookieStore.get(STUDENT_COOKIE)?.value
      if (token) {
        const session = await verifyStudentToken(token)
        if (session) nim = session.nim
      }
    } catch {
      nim = null
    }
  }
  if (!nim) return null
  return prisma.portalMahasiswa.findUnique({
    where: { nim },
  })
}

export async function GET(req: NextRequest) {
  try {
    const student = await getAuthenticatedStudent(req)
    if (!student) {
      return NextResponse.json({ error: 'Unauthorized: Sesi mahasiswa tidak ditemukan' }, { status: 401 })
    }

    const [activePeriode, submissionStats, srsSuratDefaults, masterStudent] = await Promise.all([
      prisma.periodePengguguran.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.pengajuanPengguguran.groupBy({
        by: ['status'],
        where: { nim: student.nim },
        _count: { _all: true },
      }),
      getStudentSrsSuratDefaults(student.nim),
      prisma.mahasiswa.findUnique({
        where: { nim: student.nim },
        select: { semester: true, status: true, ipk: true, phone: true, kurikulum: true },
      }),
    ])

    const stats = {
      total: 0,
      menungguProdi: 0,
      disetujuiProdi: 0,
      disetujuiAkademik: 0,
      ditolak: 0,
    }

    for (const s of submissionStats) {
      stats.total += s._count._all
      if (s.status === 'MENUNGGU_VERIFIKASI_PRODI') stats.menungguProdi += s._count._all
      if (s.status === 'DISETUJUI_PRODI') stats.disetujuiProdi += s._count._all
      if (s.status === 'DISETUJUI_AKADEMIK') stats.disetujuiAkademik += s._count._all
      if (s.status === 'DITOLAK_PRODI' || s.status === 'DITOLAK_AKADEMIK') stats.ditolak += s._count._all
    }

    const prodiInfo = resolveProdiInfo(student.prodiCode) || resolveProdiInfo(student.prodi)
    const officialProdiCode = prodiInfo?.officialCode || student.prodiCode || 'FSIH'

    const policies = await ensureProdiPolicies()
    const prodiPolicy = policies.find((p) => p.prodiCode === officialProdiCode) || {
      prodiCode: officialProdiCode,
      prodiName: prodiInfo?.name || student.prodi,
      minSks: 144,
      minIpk: 3.0,
      maxSemIpk: 7,
    }

    return NextResponse.json({
      success: true,
      student: {
        nim: student.nim,
        name: student.name,
        prodi: prodiInfo?.name || student.prodi,
        prodiCode: officialProdiCode,
        semester: masterStudent?.semester ?? 1,
        status: masterStudent?.status || 'Aktif',
        ipk: masterStudent?.ipk || '0.00',
        kurikulum: masterStudent?.kurikulum || student.kurikulum || '2024',
        email: student.email,
        phone: masterStudent?.phone || null,
        utDaerah: srsSuratDefaults.utDaerah,
        kota: srsSuratDefaults.kota,
        lastLoginAt: student.lastLoginAt,
      },
      prodiPolicy,
      stats,
      activePeriode: activePeriode
        ? {
            ...activePeriode,
            timeline: evaluatePeriodTimeline(activePeriode),
          }
        : null,
    })
  } catch (error) {
    console.error('Error fetching student profile:', error)
    return NextResponse.json({ error: 'Gagal memuat profil mahasiswa' }, { status: 500 })
  }
}


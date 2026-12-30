import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyStudentToken, STUDENT_COOKIE } from '@/lib/auth'
import { AcademicApiService } from '@/lib/academic-api'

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
  return prisma.portalMahasiswa.findUnique({ where: { nim } })
}

export async function GET(req: NextRequest) {
  try {
    const student = await getAuthenticatedStudent(req)
    if (!student) {
      return NextResponse.json({ error: 'Unauthorized: Sesi mahasiswa tidak ditemukan' }, { status: 401 })
    }

    // Ambil periode aktif
    const activePeriode = await prisma.periodePengguguran.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    })

    // Ambil pengajuan aktif mahasiswa pada periode ini (cek baik tabel PengajuanMatkulItem maupun PengajuanPengguguran lama)
    const activeSubmissions = activePeriode
      ? await prisma.pengajuanPengguguran.findMany({
          where: {
            nim: student.nim,
            periodeId: activePeriode.id,
          },
          select: {
            kodeMatkul: true,
            nomorPengajuan: true,
            status: true,
            items: {
              select: { kodeMatkul: true, status: true },
            },
          },
        })
      : []

    const appliedCourseMap = new Map<string, { nomorPengajuan: string; status: string }>()
    const activeStatuses = new Set(['MENUNGGU_VERIFIKASI_PRODI', 'DISETUJUI_PRODI', 'DISETUJUI_AKADEMIK'])

    for (const s of activeSubmissions) {
      if (s.items && s.items.length > 0) {
        for (const it of s.items) {
          if (activeStatuses.has(it.status)) {
            appliedCourseMap.set(it.kodeMatkul.toUpperCase(), {
              nomorPengajuan: s.nomorPengajuan,
              status: it.status,
            })
          }
        }
      } else if (activeStatuses.has(s.status)) {
        appliedCourseMap.set(s.kodeMatkul.toUpperCase(), {
          nomorPengajuan: s.nomorPengajuan,
          status: s.status,
        })
      }
    }

    const refresh = req.nextUrl.searchParams.get('refresh') === 'true'

    // Panggil Service Integrasi Academic API
    const apiResult = await AcademicApiService.getStudentCourses({
      nim: student.nim,
      prodiCode: student.prodiCode || student.prodi || 'FSIH',
      kurikulum: student.kurikulum || '2024',
      bypassCache: refresh,
    })

    if (!apiResult.success) {
      return NextResponse.json({
        success: false,
        source: apiResult.source,
        apiConfigured: apiResult.apiConfigured,
        message: apiResult.message || 'Gagal memuat transkrip LKAM dari server akademik UT. Silakan muat ulang halaman.',
        data: [],
      })
    }

    // Ambil kebijakan canDrop dari Master MataKuliah di DB
    const dbCourses = await prisma.mataKuliah.findMany({
      select: { kodeMatkul: true, kategori: true, canDrop: true },
    })
    const dbCourseMap = new Map(dbCourses.map((m) => [m.kodeMatkul.toUpperCase(), m]))

    // Hitung total SKS ditempuh dari LKAM (hindari double-count jika ada kode kesetaraan)
    const totalSksDitempuh = apiResult.data.reduce((sum, c) => sum + (Number(c.sks) || 0), 0)

    // Tandai status pengajuan aktif & kebijakan prodi pada setiap mata kuliah
    const enrichedData = apiResult.data.map((c) => {
      const fullCode = c.kode_mk.toUpperCase()
      const primaryCode = (c.primary_kode || c.kode_mk.split('(')[0].trim()).toUpperCase()
      const existing = appliedCourseMap.get(fullCode) || appliedCourseMap.get(primaryCode)
      const dbMk = dbCourseMap.get(primaryCode) || dbCourseMap.get(fullCode)

      const isCore = dbMk ? dbMk.kategori === 'INTI' : c.kategori_mk === 'INTI'
      const isPolicyBlocked = dbMk ? dbMk.canDrop === false : false
      const canDrop = !isCore && !isPolicyBlocked

      let dropIneligibleReason = c.dropIneligibleReason
      if (isCore) {
        dropIneligibleReason = 'Mata kuliah ini termasuk kategori Mata Kuliah Inti (KI) dan tidak dapat diajukan untuk pengguguran.'
      } else if (isPolicyBlocked) {
        dropIneligibleReason = 'Mata kuliah Non-Inti ini tidak dapat dibebaskan berdasarkan kebijakan Program Studi.'
      }

      return {
        ...c,
        kategori_mk: isCore ? 'INTI' : 'NON_INTI',
        canDrop,
        policyBlocked: !isCore && isPolicyBlocked,
        dropIneligibleReason,
        alreadyApplied: Boolean(existing),
        existingSubmissionNumber: existing?.nomorPengajuan,
        existingSubmissionStatus: existing?.status,
      }
    })

    return NextResponse.json({
      success: true,
      source: apiResult.source,
      apiConfigured: apiResult.apiConfigured,
      message: apiResult.message,
      timestamp: apiResult.timestamp,
      totalSksDitempuh,
      data: enrichedData,
    })
  } catch (error) {
    console.error('Error in student mata-kuliah endpoint:', error)
    return NextResponse.json({ error: 'Gagal memuat daftar mata kuliah' }, { status: 500 })
  }
}


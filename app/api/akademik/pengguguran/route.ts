import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'
import { evaluatePeriodTimeline, getProdiNameByCode } from '@/lib/pengguguran-utils'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { getSafeErrorMessage } from '@/lib/error-utils'

async function getCurrentUserFast(req: Request) {
  let userId = req.headers.get('x-user-id')
  let roleSlug = req.headers.get('x-user-role')
  let userName = ''
  let userEmail = req.headers.get('x-user-email') || ''

  if (!userId || !roleSlug) {
    try {
      const cookieStore = cookies()
      const token = cookieStore.get(ACCESS_COOKIE)?.value
      if (token) {
        const session = await verifyAccessToken(token)
        if (session) {
          userId = session.sub
          roleSlug = session.role
          userName = session.name || ''
          userEmail = session.email || ''
        }
      }
    } catch {
      userId = null
    }
  }

  if (!userId) return null

  // For superadmin and akademik, JWT/headers already contain all required auth context without an extra DB roundtrip
  if (roleSlug === 'superadmin' || roleSlug === 'akademik') {
    return {
      id: userId,
      name: userName,
      email: userEmail,
      prodiCode: null as string | null,
      role: { slug: roleSlug },
    }
  }

  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      prodiCode: true,
      role: { select: { slug: true } },
    },
  })
}

async function getCurrentUser(req: Request) {
  let userId = req.headers.get('x-user-id')
  if (!userId) {
    try {
      const cookieStore = cookies()
      const token = cookieStore.get(ACCESS_COOKIE)?.value
      if (token) {
        const session = await verifyAccessToken(token)
        if (session) userId = session.sub
      }
    } catch {
      userId = null
    }
  }
  if (!userId) return null
  return prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  })
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUserFast(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(100, Math.max(5, parseInt(searchParams.get('limit') || '10', 10)))
    const search = searchParams.get('search')?.trim() || ''
    const prodi = searchParams.get('prodi')?.trim() || ''
    const status = searchParams.get('status')?.trim() || ''
    const periodeId = searchParams.get('periodeId')?.trim() || ''
    const tab = searchParams.get('tab')?.trim() || ''
    const isArchivedParam = searchParams.get('isArchived')?.trim()
    const isArchiveView = tab === 'arsip' || isArchivedParam === 'true'

    // Role-based scoping
    const isSuperAdmin = user.role.slug === 'superadmin'
    const isAkademik = user.role.slug === 'akademik'
    const isKaprodi = user.role.slug === 'kaprodi'

    const where: any = {
      isArchived: isArchiveView,
    }

    const kaprodiProdiInfo = isKaprodi && user.prodiCode ? resolveProdiInfo(user.prodiCode) : null
    const kaprodiProdiCodes =
      isKaprodi && user.prodiCode
        ? kaprodiProdiInfo
          ? [kaprodiProdiInfo.officialCode, kaprodiProdiInfo.legacyCode, ...kaprodiProdiInfo.srsCodes]
          : [user.prodiCode]
        : null

    // If Kaprodi is tied to a specific prodiCode and no specific filter passed, default to their prodi
    if (kaprodiProdiCodes) {
      where.prodiCode = { in: kaprodiProdiCodes }
    } else if (prodi && prodi !== 'ALL') {
      const pInfo = resolveProdiInfo(prodi)
      if (pInfo) {
        where.prodiCode = { in: [pInfo.officialCode, pInfo.legacyCode, ...pInfo.srsCodes] }
      } else {
        where.prodiCode = prodi
      }
    }

    // Regular users (e.g., student/pengaju) only see their own submissions
    if (!isSuperAdmin && !isAkademik && !isKaprodi) {
      where.pengajuId = user.id
    }

    if (status && status !== 'ALL') {
      where.status = status
    }

    if (periodeId && periodeId !== 'ALL') {
      where.periodeId = periodeId
    }

    if (search) {
      where.OR = [
        { nomorPengajuan: { contains: search, mode: 'insensitive' } },
        { nim: { contains: search, mode: 'insensitive' } },
        { namaMahasiswa: { contains: search, mode: 'insensitive' } },
        { kodeMatkul: { contains: search, mode: 'insensitive' } },
        { namaMatkul: { contains: search, mode: 'insensitive' } },
      ]
    }

    const scopingFilter: any = {
      ...(kaprodiProdiCodes ? { prodiCode: { in: kaprodiProdiCodes } } : {}),
      ...(!isSuperAdmin && !isAkademik && !isKaprodi ? { pengajuId: user.id } : {}),
      ...(periodeId && periodeId !== 'ALL' ? { periodeId } : {}),
    }

    const [total, items, statsRaw, activePeriode] = await Promise.all([
      prisma.pengajuanPengguguran.count({ where }),
      prisma.pengajuanPengguguran.findMany({
        where,
        select: {
          id: true,
          nomorPengajuan: true,
          periodeId: true,
          pengajuId: true,
          nim: true,
          namaMahasiswa: true,
          prodiCode: true,
          prodiName: true,
          mataKuliahId: true,
          kodeMatkul: true,
          namaMatkul: true,
          sks: true,
          kategoriMatkul: true,
          kurikulum: true,
          alasan: true,
          lampiranNama: true,
          suratPermohonanNama: true,
          utDaerahSurat: true,
          masaRegistrasiSurat: true,
          kotaSurat: true,
          totalSksDitempuh: true,
          ipkSaatPengajuan: true,
          status: true,
          isArchived: true,
          archivedAt: true,
          archivedById: true,
          archivedByName: true,
          verifikatorProdiId: true,
          verifikatorProdiName: true,
          verifikasiProdiAt: true,
          catatanProdi: true,
          keputusanAkademikId: true,
          keputusanAkademikName: true,
          keputusanAkademikAt: true,
          catatanAkademik: true,
          createdAt: true,
          updatedAt: true,
          periode: { select: { id: true, semester: true, tahunAkademik: true, nama: true } },
          items: {
            select: {
              id: true,
              kodeMatkul: true,
              namaMatkul: true,
              sks: true,
              grade: true,
              status: true,
            },
            orderBy: { kodeMatkul: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      // Single grouped stats query for both active and archived items
      prisma.pengajuanPengguguran.groupBy({
        by: ['status', 'isArchived'],
        where: scopingFilter,
        _count: { _all: true },
      }),
      prisma.periodePengguguran.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
    ])

    const statsMap: Record<string, number> = {
      TOTAL: 0,
      MENUNGGU_VERIFIKASI_PRODI: 0,
      DISETUJUI_PRODI: 0,
      DISETUJUI_AKADEMIK: 0,
      DITOLAK_PRODI: 0,
      DITOLAK_AKADEMIK: 0,
    }
    let arsipCount = 0

    for (const s of statsRaw) {
      if (s.isArchived) {
        arsipCount += s._count._all
      } else {
        statsMap[s.status] = (statsMap[s.status] || 0) + s._count._all
        statsMap.TOTAL += s._count._all
      }
    }

    const summary = {
      total: statsMap.TOTAL,
      menungguProdi: statsMap.MENUNGGU_VERIFIKASI_PRODI,
      disetujuiProdi: statsMap.DISETUJUI_PRODI,
      disetujuiAkademik: statsMap.DISETUJUI_AKADEMIK,
      ditolak: statsMap.DITOLAK_PRODI + statsMap.DITOLAK_AKADEMIK,
      arsip: arsipCount,
    }

    const activeTimeline = activePeriode ? evaluatePeriodTimeline(activePeriode) : null

    const lightItems = items.map((item) => ({
      ...item,
      hasSignature: true,
      hasSurat: Boolean(item.suratPermohonanNama),
    }))

    return NextResponse.json({
      success: true,
      data: lightItems,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      summary,
      activePeriode: activePeriode
        ? {
            ...activePeriode,
            timeline: activeTimeline,
          }
        : null,
      currentUserRole: user.role.slug,
      userProdiCode: user.prodiCode,
    })
  } catch (error) {
    console.error('Error fetching pengajuan pengguguran:', error)
    return NextResponse.json({ error: 'Gagal memuat data pengajuan pengguguran mata kuliah' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized: Harap login terlebih dahulu' }, { status: 401 })
    }

    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Body permintaan tidak valid' }, { status: 400 })
    }

    const { nim, namaMahasiswa, prodiCode, mataKuliahId, mataKuliahIds, alasan, periodeId } = body

    const courseIds: string[] = Array.isArray(mataKuliahIds) && mataKuliahIds.length > 0
      ? mataKuliahIds.map(String)
      : mataKuliahId ? [String(mataKuliahId)] : []

    if (!nim || !namaMahasiswa || !prodiCode || courseIds.length === 0 || !alasan) {
      return NextResponse.json(
        { error: 'Semua kolom wajib diisi (NIM, Nama Mahasiswa, Program Studi, Mata Kuliah, dan Alasan)' },
        { status: 400 }
      )
    }

    if (alasan.trim().length < 10) {
      return NextResponse.json({ error: 'Alasan pengguguran minimal 10 karakter' }, { status: 400 })
    }

    // 1. Validasi Periode
    const periode = periodeId
      ? await prisma.periodePengguguran.findUnique({ where: { id: periodeId } })
      : await prisma.periodePengguguran.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } })

    if (!periode || !periode.isActive) {
      return NextResponse.json(
        { error: 'Periode pengajuan pengguguran mata kuliah tidak ditemukan atau sudah dinonaktifkan.' },
        { status: 400 }
      )
    }

    const timeline = evaluatePeriodTimeline(periode)
    if (!timeline.isPengajuanOpen) {
      return NextResponse.json(
        {
          error:
            'Periode pengajuan pengguguran mata kuliah saat ini tidak aktif atau sudah ditutup. Pengajuan hanya dapat dilakukan sesuai jadwal.',
        },
        { status: 400 }
      )
    }

    // 2. Validasi Mata Kuliah yang Dipilih
    const targetCourses = await prisma.mataKuliah.findMany({
      where: { id: { in: courseIds } },
    })

    if (targetCourses.length !== courseIds.length) {
      return NextResponse.json(
        { error: 'Satu atau lebih mata kuliah yang dipilih tidak ditemukan dalam sistem.' },
        { status: 400 }
      )
    }

    // Validasi setiap mata kuliah (kategori NON_INTI & kebijakan canDrop)
    for (const mk of targetCourses) {
      if (!mk.isActive) {
        return NextResponse.json({ error: `Mata kuliah ${mk.kodeMatkul} sedang tidak aktif.` }, { status: 400 })
      }
      if (mk.kategori === 'INTI') {
        return NextResponse.json(
          {
            error: `Mata kuliah ${mk.kodeMatkul} - ${mk.namaMatkul} termasuk kategori Mata Kuliah Inti dan tidak dapat digugurkan.`,
          },
          { status: 400 }
        )
      }
      if (mk.canDrop === false) {
        return NextResponse.json(
          {
            error: `Mata kuliah ${mk.kodeMatkul} - ${mk.namaMatkul} tidak dapat dibebaskan berdasarkan kebijakan Program Studi.`,
          },
          { status: 400 }
        )
      }
    }

    // 3. Pencegahan Pengajuan Ganda
    const existingItem = await prisma.pengajuanMatkulItem.findFirst({
      where: {
        mataKuliahId: { in: courseIds },
        status: { in: ['MENUNGGU_VERIFIKASI_PRODI', 'DISETUJUI_PRODI', 'DISETUJUI_AKADEMIK'] },
        pengajuan: {
          nim: nim.trim(),
          periodeId: periode.id,
        },
      },
      select: { kodeMatkul: true },
    })

    const existingLegacy = !existingItem
      ? await prisma.pengajuanPengguguran.findFirst({
          where: {
            nim: nim.trim(),
            mataKuliahId: { in: courseIds },
            periodeId: periode.id,
            status: { in: ['MENUNGGU_VERIFIKASI_PRODI', 'DISETUJUI_PRODI', 'DISETUJUI_AKADEMIK'] },
            items: { none: {} },
          },
          select: { kodeMatkul: true },
        })
      : null

    if (existingItem || existingLegacy) {
      const dupCode = existingItem?.kodeMatkul || existingLegacy?.kodeMatkul
      return NextResponse.json(
        {
          error: `Mahasiswa dengan NIM ${nim} sudah memiliki pengajuan aktif untuk mata kuliah: ${dupCode} pada periode ini.`,
        },
        { status: 400 }
      )
    }

    const prodiName = getProdiNameByCode(prodiCode)

    // 4. Transaksi Database: 1 Pengajuan Induk per NIM dengan banyak Item Mata Kuliah
    const createdSubmission = await prisma.$transaction(async (tx) => {
      const latestRecord = await tx.pengajuanPengguguran.findFirst({
        where: { periodeId: periode.id },
        orderBy: { nomorPengajuan: 'desc' },
        select: { nomorPengajuan: true },
      })

      let maxSerial = 0
      if (latestRecord?.nomorPengajuan) {
        const parts = latestRecord.nomorPengajuan.split('-')
        const parsedNum = parseInt(parts[parts.length - 1] || '0', 10)
        if (!isNaN(parsedNum)) maxSerial = parsedNum
      }

      const serial = String(maxSerial + 1).padStart(4, '0')
      const nomorPengajuan = `PG-${periode.semester}-${serial}`
      const firstMk = targetCourses[0]
      const totalSksSelected = targetCourses.reduce((sum, mk) => sum + (mk.sks || 0), 0)
      const summaryKode =
        targetCourses.length === 1
          ? firstMk.kodeMatkul
          : `${firstMk.kodeMatkul} (+${targetCourses.length - 1} MK)`
      const summaryNama =
        targetCourses.length === 1
          ? firstMk.namaMatkul
          : targetCourses.map((mk) => `${mk.kodeMatkul} - ${mk.namaMatkul}`).join(', ')

      const created = await tx.pengajuanPengguguran.create({
        data: {
          nomorPengajuan,
          periodeId: periode.id,
          pengajuId: user.id,
          nim: nim.trim(),
          namaMahasiswa: namaMahasiswa.trim(),
          prodiCode: prodiCode.trim().toUpperCase(),
          prodiName,
          mataKuliahId: firstMk.id,
          kodeMatkul: summaryKode,
          namaMatkul: summaryNama,
          sks: totalSksSelected,
          kategoriMatkul: firstMk.kategori,
          alasan: alasan.trim(),
          status: 'MENUNGGU_VERIFIKASI_PRODI',
          items: {
            create: targetCourses.map((mk) => ({
              mataKuliahId: mk.id,
              kodeMatkul: mk.kodeMatkul,
              namaMatkul: mk.namaMatkul,
              sks: mk.sks,
              kategoriMatkul: mk.kategori,
              status: 'MENUNGGU_VERIFIKASI_PRODI',
            })),
          },
        },
        include: {
          items: { orderBy: { kodeMatkul: 'asc' } },
        },
      })

      await tx.riwayatPengguguran.create({
        data: {
          pengajuanId: created.id,
          statusAwal: null,
          statusAkhir: 'MENUNGGU_VERIFIKASI_PRODI',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role.name,
          catatan: `Pengajuan pengguguran (${targetCourses.map((m) => m.kodeMatkul).join(', ')}) diajukan ke Program Studi.`,
          action: 'SUBMIT',
        },
      })

      return created
    })

    const courseCodes = targetCourses.map((m) => m.kodeMatkul).join(', ')
    await createAuditLog(
      `Membuat Pengajuan Pengguguran MK (${createdSubmission.nomorPengajuan}: ${courseCodes} - NIM ${nim})`,
      req
    )

    return NextResponse.json(
      {
        success: true,
        message: `Pengajuan ${createdSubmission.nomorPengajuan} (${targetCourses.length} mata kuliah) berhasil dikirim ke Program Studi.`,
        data: createdSubmission,
        count: targetCourses.length,
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('Error creating pengajuan pengguguran:', error)
    return NextResponse.json(
      { error: getSafeErrorMessage(error, 'Terjadi kendala saat memproses pengajuan. Silakan coba kembali.') },
      { status: 500 }
    )
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const isSuperAdmin = user.role.slug === 'superadmin'
    const isAkademik = user.role.slug === 'akademik'
    const isKaprodi = user.role.slug === 'kaprodi'

    if (!isSuperAdmin && !isAkademik && !isKaprodi) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const { action, ids, periodeId } = body

    if (action === 'archive-all-finished') {
      const whereCondition: any = {
        status: { in: ['DISETUJUI_AKADEMIK', 'DITOLAK_PRODI', 'DITOLAK_AKADEMIK'] },
        isArchived: false,
      }
      if (isKaprodi && user.prodiCode) {
        const pInfo = resolveProdiInfo(user.prodiCode)
        whereCondition.prodiCode = pInfo
          ? { in: [pInfo.officialCode, pInfo.legacyCode, ...pInfo.srsCodes] }
          : user.prodiCode
      }
      if (periodeId && periodeId !== 'ALL') {
        whereCondition.periodeId = periodeId
      }

      const targets = await prisma.pengajuanPengguguran.findMany({
        where: whereCondition,
        select: { id: true, status: true, nomorPengajuan: true },
      })

      if (targets.length === 0) {
        return NextResponse.json({
          success: true,
          count: 0,
          message: 'Tidak ada pengajuan selesai atau ditolak yang perlu diarsipkan saat ini.',
        })
      }

      const now = new Date()
      await prisma.$transaction([
        prisma.pengajuanPengguguran.updateMany({
          where: { id: { in: targets.map((t) => t.id) } },
          data: {
            isArchived: true,
            archivedAt: now,
            archivedById: user.id,
            archivedByName: user.name,
          },
        }),
        prisma.riwayatPengguguran.createMany({
          data: targets.map((t) => ({
            pengajuanId: t.id,
            statusAwal: t.status,
            statusAkhir: t.status,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role.slug,
            action: 'ARSIPKAN',
            catatan: 'Pengajuan dipindahkan ke arsip secara kolektif oleh admin',
            createdAt: now,
          })),
        }),
      ])

      await createAuditLog(
        `Mengarsipkan ${targets.length} Pengajuan Pengguguran yang telah selesai/ditolak`,
        req
      )

      return NextResponse.json({
        success: true,
        count: targets.length,
        message: `${targets.length} pengajuan berhasil dipindahkan ke menu Arsip. Riwayat pengajuan mahasiswa tetap tersimpan aman.`,
      })
    }

    if (action === 'archive-selected' && Array.isArray(ids) && ids.length > 0) {
      const now = new Date()
      const targets = await prisma.pengajuanPengguguran.findMany({
        where: {
          id: { in: ids },
          status: { in: ['DISETUJUI_AKADEMIK', 'DITOLAK_PRODI', 'DITOLAK_AKADEMIK'] },
          isArchived: false,
        },
        select: { id: true, status: true },
      })

      if (targets.length === 0) {
        return NextResponse.json(
          { error: 'Tidak ada pengajuan berstatus selesai atau ditolak yang valid untuk diarsipkan.' },
          { status: 400 }
        )
      }

      await prisma.$transaction([
        prisma.pengajuanPengguguran.updateMany({
          where: { id: { in: targets.map((t) => t.id) } },
          data: {
            isArchived: true,
            archivedAt: now,
            archivedById: user.id,
            archivedByName: user.name,
          },
        }),
        prisma.riwayatPengguguran.createMany({
          data: targets.map((t) => ({
            pengajuanId: t.id,
            statusAwal: t.status,
            statusAkhir: t.status,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role.slug,
            action: 'ARSIPKAN',
            catatan: 'Pengajuan dipindahkan ke arsip oleh admin',
            createdAt: now,
          })),
        }),
      ])

      return NextResponse.json({
        success: true,
        count: targets.length,
        message: `${targets.length} pengajuan berhasil dipindahkan ke menu Arsip.`,
      })
    }

    if (action === 'restore-selected' && Array.isArray(ids) && ids.length > 0) {
      const now = new Date()
      const targets = await prisma.pengajuanPengguguran.findMany({
        where: { id: { in: ids }, isArchived: true },
        select: { id: true, status: true },
      })

      await prisma.$transaction([
        prisma.pengajuanPengguguran.updateMany({
          where: { id: { in: targets.map((t) => t.id) } },
          data: {
            isArchived: false,
            archivedAt: null,
            archivedById: null,
            archivedByName: null,
          },
        }),
        prisma.riwayatPengguguran.createMany({
          data: targets.map((t) => ({
            pengajuanId: t.id,
            statusAwal: t.status,
            statusAkhir: t.status,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role.slug,
            action: 'PULIHKAN',
            catatan: 'Pengajuan dipulihkan dari arsip ke daftar aktif',
            createdAt: now,
          })),
        }),
      ])

      return NextResponse.json({
        success: true,
        count: targets.length,
        message: `${targets.length} pengajuan berhasil dipulihkan ke daftar aktif.`,
      })
    }

    if (action === 'delete-selected' && Array.isArray(ids) && ids.length > 0) {
      const targets = await prisma.pengajuanPengguguran.findMany({
        where: {
          id: { in: ids },
          ...(isSuperAdmin ? {} : { isArchived: true }),
        },
        select: { id: true, nomorPengajuan: true },
      })

      if (targets.length === 0) {
        return NextResponse.json(
          { error: 'Tidak ada pengajuan di dalam arsip yang valid untuk dihapus permanen.' },
          { status: 400 }
        )
      }

      await prisma.pengajuanPengguguran.deleteMany({
        where: { id: { in: targets.map((t) => t.id) } },
      })

      await createAuditLog(
        `Menghapus permanen ${targets.length} Pengajuan Pengguguran dari Arsip`,
        req
      )

      return NextResponse.json({
        success: true,
        count: targets.length,
        message: `${targets.length} pengajuan berhasil dihapus secara permanen dari arsip.`,
      })
    }

    if (action === 'batch-verifikasi-prodi' && Array.isArray(ids) && ids.length > 0) {
      if (!isKaprodi && !isSuperAdmin) {
        return NextResponse.json(
          { error: 'Hanya Petugas Program Studi (Kaprodi) atau Administrator yang berhak melakukan verifikasi ini.' },
          { status: 403 }
        )
      }

      const { keputusan, catatan } = body
      if (!keputusan || !['SETUJU', 'TOLAK'].includes(keputusan)) {
        return NextResponse.json({ error: 'Keputusan tidak valid (harus SETUJU atau TOLAK).' }, { status: 400 })
      }
      if (keputusan === 'TOLAK' && (!catatan || String(catatan).trim().length < 5)) {
        return NextResponse.json(
          { error: 'Alasan penolakan Program Studi wajib dicantumkan (minimal 5 karakter).' },
          { status: 400 }
        )
      }

      const kaprodiPInfo = isKaprodi && user.prodiCode ? resolveProdiInfo(user.prodiCode) : null
      const kaprodiCodes =
        isKaprodi && user.prodiCode
          ? kaprodiPInfo
            ? [kaprodiPInfo.officialCode, kaprodiPInfo.legacyCode, ...kaprodiPInfo.srsCodes]
            : [user.prodiCode]
          : null

      const candidates = await prisma.pengajuanPengguguran.findMany({
        where: {
          id: { in: ids },
          status: 'MENUNGGU_VERIFIKASI_PRODI',
          ...(kaprodiCodes ? { prodiCode: { in: kaprodiCodes } } : {}),
        },
        include: { periode: true },
      })

      const eligible = candidates.filter((p) => evaluatePeriodTimeline(p.periode).isVerifikasiProdiOpen)
      if (eligible.length === 0) {
        return NextResponse.json(
          {
            error:
              candidates.length === 0
                ? 'Tidak ada pengajuan terpilih yang berstatus Menunggu Verifikasi Prodi.'
                : 'Periode verifikasi Program Studi sedang tidak aktif untuk pengajuan yang dipilih.',
          },
          { status: 400 }
        )
      }

      const now = new Date()
      const nextStatus = keputusan === 'SETUJU' ? 'DISETUJUI_PRODI' : 'DITOLAK_PRODI'
      const actionName = keputusan === 'SETUJU' ? 'VERIFIKASI_PRODI_SETUJU' : 'VERIFIKASI_PRODI_TOLAK'
      const noteText =
        String(catatan || '').trim() ||
        (keputusan === 'SETUJU' ? 'Disetujui oleh Program Studi.' : 'Ditolak oleh Program Studi.')

      await prisma.$transaction([
        prisma.pengajuanMatkulItem.updateMany({
          where: {
            pengajuanId: { in: eligible.map((e) => e.id) },
            status: 'MENUNGGU_VERIFIKASI_PRODI',
          },
          data: {
            status: nextStatus,
            verifikatorProdiId: user.id,
            verifikatorProdiName: user.name,
            verifikasiProdiAt: now,
            catatanProdi: catatan ? String(catatan).trim() : null,
          },
        }),
        prisma.pengajuanPengguguran.updateMany({
          where: { id: { in: eligible.map((e) => e.id) } },
          data: {
            status: nextStatus,
            verifikatorProdiId: user.id,
            verifikatorProdiName: user.name,
            verifikasiProdiAt: now,
            catatanProdi: catatan ? String(catatan).trim() : null,
          },
        }),
        prisma.riwayatPengguguran.createMany({
          data: eligible.map((e) => ({
            pengajuanId: e.id,
            statusAwal: 'MENUNGGU_VERIFIKASI_PRODI',
            statusAkhir: nextStatus,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role.name,
            catatan: noteText,
            action: actionName,
            createdAt: now,
          })),
        }),
      ])

      await createAuditLog(
        `VERIFIKASI_PRODI_MASSAL (${keputusan}): ${eligible.length} pengajuan diproses`,
        req
      )

      return NextResponse.json({
        success: true,
        count: eligible.length,
        message: `${eligible.length} pengajuan berhasil ${keputusan === 'SETUJU' ? 'disetujui' : 'ditolak'} oleh Program Studi.`,
      })
    }

    if (action === 'batch-keputusan-akademik' && Array.isArray(ids) && ids.length > 0) {
      if (!isAkademik && !isSuperAdmin) {
        return NextResponse.json(
          { error: 'Hanya Staf Akademik atau Administrator yang berhak mengambil keputusan akhir ini.' },
          { status: 403 }
        )
      }

      const { keputusan, catatan } = body
      if (!keputusan || !['SETUJU', 'TOLAK'].includes(keputusan)) {
        return NextResponse.json({ error: 'Keputusan tidak valid (harus SETUJU atau TOLAK).' }, { status: 400 })
      }
      if (keputusan === 'TOLAK' && (!catatan || String(catatan).trim().length < 5)) {
        return NextResponse.json(
          { error: 'Alasan penolakan Bagian Akademik wajib dicantumkan (minimal 5 karakter).' },
          { status: 400 }
        )
      }

      const candidates = await prisma.pengajuanPengguguran.findMany({
        where: {
          id: { in: ids },
          status: 'DISETUJUI_PRODI',
        },
        include: { periode: true },
      })

      const eligible = candidates.filter((p) => evaluatePeriodTimeline(p.periode).isKeputusanAkademikOpen)
      if (eligible.length === 0) {
        return NextResponse.json(
          {
            error:
              candidates.length === 0
                ? 'Tidak ada pengajuan terpilih yang berstatus Disetujui Prodi.'
                : 'Periode keputusan Bagian Akademik sedang tidak aktif untuk pengajuan yang dipilih.',
          },
          { status: 400 }
        )
      }

      const now = new Date()
      const nextStatus = keputusan === 'SETUJU' ? 'DISETUJUI_AKADEMIK' : 'DITOLAK_AKADEMIK'
      const actionName = keputusan === 'SETUJU' ? 'AKADEMIK_SETUJU' : 'AKADEMIK_TOLAK'
      const noteText =
        String(catatan || '').trim() ||
        (keputusan === 'SETUJU'
          ? 'Pengguguran disetujui resmi oleh Bagian Akademik (Selesai).'
          : 'Ditolak oleh Bagian Akademik.')

      await prisma.$transaction([
        prisma.pengajuanMatkulItem.updateMany({
          where: {
            pengajuanId: { in: eligible.map((e) => e.id) },
            status: 'DISETUJUI_PRODI',
          },
          data: {
            status: nextStatus,
            keputusanAkademikId: user.id,
            keputusanAkademikName: user.name,
            keputusanAkademikAt: now,
            catatanAkademik: catatan ? String(catatan).trim() : null,
          },
        }),
        prisma.pengajuanPengguguran.updateMany({
          where: { id: { in: eligible.map((e) => e.id) } },
          data: {
            status: nextStatus,
            keputusanAkademikId: user.id,
            keputusanAkademikName: user.name,
            keputusanAkademikAt: now,
            catatanAkademik: catatan ? String(catatan).trim() : null,
            ...(nextStatus === 'DISETUJUI_AKADEMIK'
              ? {
                  isArchived: true,
                  archivedAt: now,
                  archivedById: user.id,
                  archivedByName: user.name,
                }
              : {}),
          },
        }),
        prisma.riwayatPengguguran.createMany({
          data: eligible.map((e) => ({
            pengajuanId: e.id,
            statusAwal: 'DISETUJUI_PRODI',
            statusAkhir: nextStatus,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role.name,
            catatan: noteText,
            action: actionName,
            createdAt: now,
          })),
        }),
      ])

      await createAuditLog(
        `KEPUTUSAN_AKADEMIK_MASSAL (${keputusan}): ${eligible.length} pengajuan diproses`,
        req
      )

      return NextResponse.json({
        success: true,
        count: eligible.length,
        message: `${eligible.length} pengajuan berhasil ${keputusan === 'SETUJU' ? 'disetujui akhir' : 'ditolak'} oleh Bagian Akademik.`,
      })
    }

    return NextResponse.json({ error: 'Aksi batch tidak dikenali' }, { status: 400 })
  } catch (error: any) {
    console.error('Error handling batch action:', error)
    return NextResponse.json({ error: getSafeErrorMessage(error, 'Gagal memproses aksi massal. Silakan coba kembali.') }, { status: 500 })
  }
}



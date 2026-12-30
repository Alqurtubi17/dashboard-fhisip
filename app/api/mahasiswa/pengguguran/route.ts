import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyStudentToken, STUDENT_COOKIE } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'
import { evaluatePeriodTimeline } from '@/lib/pengguguran-utils'
import { isGeneralUniversityCourse, resolveProdiInfo } from '@/lib/prodi-codes'
import { ensureProdiPolicies } from '@/lib/prodi-policy'
import { compressText, decompressText } from '@/lib/db-compress'
import { buildStudentGradeMap, isValidGrade, resolveItemGrade } from '@/lib/pengguguran-grades'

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

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(50, Math.max(5, parseInt(searchParams.get('limit') || '10', 10)))
    const status = searchParams.get('status')?.trim() || ''

    const where: any = { nim: student.nim }
    if (status && status !== 'ALL') {
      where.status = status
    }

    const [total, items] = await Promise.all([
      prisma.pengajuanPengguguran.count({ where }),
      prisma.pengajuanPengguguran.findMany({
        where,
        include: {
          periode: { select: { id: true, semester: true, tahunAkademik: true, nama: true } },
          mataKuliah: { select: { id: true, kodeMatkul: true, namaMatkul: true, sks: true, kategori: true } },
          items: { orderBy: { kodeMatkul: 'asc' } },
          riwayat: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])

    const hasMissingGrades = items.some((p) => p.items.some((it) => !isValidGrade(it.grade)))
    const gradeMap = hasMissingGrades
      ? await buildStudentGradeMap({
          nim: student.nim,
          prodiCode: student.prodiCode,
          kurikulum: student.kurikulum,
        })
      : new Map<string, string>()

    const lightItems = items.map(({ signatureData: _sig, suratPermohonanUrl: _url, items: subItems, ...rest }) => ({
      ...rest,
      items: subItems.map((it) => ({
        ...it,
        grade: resolveItemGrade(it, gradeMap),
      })),
      signatureData: decompressText(_sig),
      hasSurat: Boolean(_url),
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
    })
  } catch (error) {
    console.error('Error fetching student submissions:', error)
    return NextResponse.json({ error: 'Gagal memuat riwayat pengajuan' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const student = await getAuthenticatedStudent(req)
    if (!student) {
      return NextResponse.json({ error: 'Unauthorized: Sesi mahasiswa tidak ditemukan' }, { status: 401 })
    }

    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid' }, { status: 400 })
    }

    const {
      kodeMatkul,
      courses,
      kodeMatkulList,
      alasan,
      lampiranUrl,
      lampiranNama,
      signatureData,
      suratPermohonanUrl,
      suratPermohonanNama,
      utDaerahSurat,
      masaRegistrasiSurat,
      kotaSurat,
      totalSksDitempuh,
      ipkSaatPengajuan,
    } = body

    if (suratPermohonanUrl && !String(suratPermohonanUrl).startsWith('data:application/pdf')) {
      return NextResponse.json(
        { error: 'File surat permohonan harus berformat PDF.' },
        { status: 400 }
      )
    }

    if (lampiranUrl && !String(lampiranUrl).startsWith('data:application/pdf')) {
      return NextResponse.json(
        { error: 'Berkas pendukung harus berformat PDF.' },
        { status: 400 }
      )
    }

    // Mendukung pengajuan satu atau banyak mata kuliah sekaligus
    type CourseInput = {
      kodeMatkul?: string
      kode_mk?: string
      namaMatkul?: string
      nama_mk?: string
      sks?: number
      grade?: string
    }

    let inputCourses: CourseInput[] = []
    if (Array.isArray(courses) && courses.length > 0) {
      inputCourses = courses
    } else if (Array.isArray(kodeMatkulList) && kodeMatkulList.length > 0) {
      inputCourses = kodeMatkulList.map((k: string) => ({ kodeMatkul: k }))
    } else if (kodeMatkul) {
      inputCourses = [{
        kodeMatkul,
        namaMatkul: body.namaMatkul,
        sks: body.sks,
      }]
    }

    if (inputCourses.length === 0 || !alasan) {
      return NextResponse.json({ error: 'Pilih minimal 1 mata kuliah dan isi alasan pengguguran' }, { status: 400 })
    }

    if (alasan.trim().length < 10) {
      return NextResponse.json({ error: 'Alasan pengguguran minimal 10 karakter' }, { status: 400 })
    }

    if (!signatureData || String(signatureData).trim().length < 20) {
      return NextResponse.json(
        { error: 'Tanda tangan digital mahasiswa wajib dibubuhkan sebelum mengajukan permohonan.' },
        { status: 400 }
      )
    }

    if (!utDaerahSurat?.trim() || !masaRegistrasiSurat?.trim() || !kotaSurat?.trim()) {
      return NextResponse.json(
        { error: 'UT Daerah, Masa Registrasi, dan Kota pada surat permohonan wajib diisi sebelum mengirim pengajuan.' },
        { status: 400 }
      )
    }

    // Validasi Ketentuan IPK & Semester Prodi
    const prodiInfo = resolveProdiInfo(student.prodiCode) || resolveProdiInfo(student.prodi)
    const officialProdiCode = prodiInfo?.officialCode || student.prodiCode || 'FSIH'
    const [policies, masterStudent] = await Promise.all([
      ensureProdiPolicies(),
      prisma.mahasiswa.findUnique({
        where: { nim: student.nim },
        select: { ipk: true, semester: true },
      }),
    ])
    const policy = policies.find((p) => p.prodiCode === officialProdiCode)
    const numericIpk = parseFloat(String(ipkSaatPengajuan ?? masterStudent?.ipk ?? '0').replace(',', '.')) || 0
    const numericSemester = Number(masterStudent?.semester) || 1

    if (policy && numericSemester > policy.maxSemIpk && numericIpk < policy.minIpk) {
      return NextResponse.json(
        {
          error: `Pengajuan pengguguran tidak dapat dilakukan karena IPK Anda (${numericIpk.toFixed(2)}) berada di bawah batas kelulusan (${policy.minIpk.toFixed(2)}) pada semester di atas ${policy.maxSemIpk}.`,
        },
        { status: 400 }
      )
    }

    // 1. Validasi Periode Aktif
    const activePeriode = await prisma.periodePengguguran.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    })

    if (!activePeriode) {
      return NextResponse.json({ error: 'Tidak ada periode pengguguran yang aktif saat ini.' }, { status: 400 })
    }

    const timeline = evaluatePeriodTimeline(activePeriode)
    if (!timeline.isPengajuanOpen) {
      return NextResponse.json(
        {
          error:
            'Periode pengajuan pengguguran mata kuliah saat ini tidak aktif atau sudah ditutup. Pengajuan hanya dapat dilakukan sesuai jadwal resmi.',
        },
        { status: 400 }
      )
    }

    // 2. Validasi & Siapkan Setiap Mata Kuliah (batch lookup untuk menghindari N+1 query)
    const parsedInputs = inputCourses
      .map((cInput: any) => {
        const rawCode = String(cInput.kodeMatkul || cInput.kode_mk || '').trim().toUpperCase()
        if (!rawCode) return null
        const primaryCode = rawCode.split('(')[0].trim()
        return { rawCode, primaryCode, cInput }
      })
      .filter((x): x is { rawCode: string; primaryCode: string; cInput: any } => Boolean(x))

    const allLookupCodes = Array.from(
      new Set(parsedInputs.flatMap((p) => [p.rawCode, p.primaryCode]))
    )

    const existingCourses =
      allLookupCodes.length > 0
        ? await prisma.mataKuliah.findMany({
            where: { kodeMatkul: { in: allLookupCodes } },
          })
        : []

    const courseByCode = new Map(existingCourses.map((c) => [c.kodeMatkul, c]))

    // Buat mata kuliah yang belum ada di master secara batch
    const missingCoursesData: any[] = []
    const seenMissingCodes = new Set<string>()
    for (const { rawCode, primaryCode, cInput } of parsedInputs) {
      if (courseByCode.has(rawCode) || courseByCode.has(primaryCode) || seenMissingCodes.has(primaryCode)) {
        continue
      }
      seenMissingCodes.add(primaryCode)
      const courseName = String(cInput.namaMatkul || cInput.nama_mk || primaryCode)
      const upperName = courseName.toUpperCase()
      const isCore =
        isGeneralUniversityCourse(primaryCode) ||
        primaryCode.startsWith('MKWN') ||
        primaryCode.startsWith('MKWU') ||
        primaryCode.startsWith('MKDU') ||
        primaryCode.startsWith('MKDI') ||
        primaryCode.endsWith('4500') ||
        primaryCode.endsWith('4560') ||
        upperName.includes('TUGAS AKHIR PROGRAM') ||
        upperName.includes('KARYA ILMIAH') ||
        upperName.includes('PANCASILA') ||
        upperName.includes('KEWARGANEGARAAN') ||
        upperName.includes('BAHASA INDONESIA') ||
        upperName.includes('AGAMA')

      missingCoursesData.push({
        kodeMatkul: primaryCode,
        namaMatkul: courseName,
        sks: parseInt(String(cInput.sks || '3'), 10) || 3,
        prodiCode: student.prodiCode || 'FSIH',
        prodiName: student.prodi || 'FHISIP',
        kategori: isCore ? 'INTI' : 'NON_INTI',
        isActive: true,
      })
    }

    if (missingCoursesData.length > 0) {
      await prisma.mataKuliah.createMany({
        data: missingCoursesData,
        skipDuplicates: true,
      })
      const createdCourses = await prisma.mataKuliah.findMany({
        where: { kodeMatkul: { in: missingCoursesData.map((m) => m.kodeMatkul) } },
      })
      for (const c of createdCourses) {
        courseByCode.set(c.kodeMatkul, c)
      }
    }

    const resolvedCourses = parsedInputs
      .map(({ rawCode, primaryCode, cInput }) => ({
        course: courseByCode.get(rawCode) || courseByCode.get(primaryCode),
        cInput,
      }))
      .filter((x): x is { course: NonNullable<typeof x.course>; cInput: any } => Boolean(x.course))

    const resolvedCourseIds = Array.from(new Set(resolvedCourses.map((r) => r.course.id)))

    const [existingItemsList, existingLegacyList] =
      resolvedCourseIds.length > 0
        ? await Promise.all([
            prisma.pengajuanMatkulItem.findMany({
              where: {
                mataKuliahId: { in: resolvedCourseIds },
                status: { in: ['MENUNGGU_VERIFIKASI_PRODI', 'DISETUJUI_PRODI', 'DISETUJUI_AKADEMIK'] },
                pengajuan: {
                  nim: student.nim,
                  periodeId: activePeriode.id,
                },
              },
              include: { pengajuan: { select: { nomorPengajuan: true } } },
            }),
            prisma.pengajuanPengguguran.findMany({
              where: {
                nim: student.nim,
                mataKuliahId: { in: resolvedCourseIds },
                periodeId: activePeriode.id,
                status: { in: ['MENUNGGU_VERIFIKASI_PRODI', 'DISETUJUI_PRODI', 'DISETUJUI_AKADEMIK'] },
                items: { none: {} },
              },
              select: { mataKuliahId: true, nomorPengajuan: true },
            }),
          ])
        : [[], []]

    const activeItemByCourseId = new Map(
      existingItemsList.map((it) => [it.mataKuliahId, it.pengajuan.nomorPengajuan])
    )
    const activeLegacyByCourseId = new Map(
      existingLegacyList.map((it) => [it.mataKuliahId, it.nomorPengajuan])
    )

    const validatedCourses: any[] = []
    for (const { course, cInput } of resolvedCourses) {
      if (!course.isActive) {
        return NextResponse.json({ error: `Mata kuliah ${course.kodeMatkul} sedang tidak aktif.` }, { status: 400 })
      }

      if (course.kategori === 'INTI') {
        return NextResponse.json(
          {
            error: `Mata kuliah ${course.kodeMatkul} - ${course.namaMatkul} termasuk kategori Mata Kuliah Inti dan tidak dapat digugurkan.`,
          },
          { status: 400 }
        )
      }

      if (course.canDrop === false) {
        return NextResponse.json(
          {
            error: `Mata kuliah ${course.kodeMatkul} - ${course.namaMatkul} tidak dapat dibebaskan berdasarkan kebijakan Program Studi.`,
          },
          { status: 400 }
        )
      }

      const duplicateNo =
        activeItemByCourseId.get(course.id) || activeLegacyByCourseId.get(course.id)
      if (duplicateNo) {
        return NextResponse.json(
          {
            error: `Anda sudah memiliki pengajuan aktif (${duplicateNo}) untuk mata kuliah ${course.kodeMatkul} pada periode ini.`,
          },
          { status: 400 }
        )
      }

      validatedCourses.push({
        ...course,
        grade: isValidGrade(cInput.grade) ? String(cInput.grade).trim() : null,
      })
    }

    if (validatedCourses.length === 0) {
      return NextResponse.json({ error: 'Tidak ada mata kuliah valid yang dipilih untuk diajukan.' }, { status: 400 })
    }

    // 3. Simpan 1 Pengajuan Induk per NIM berisi N item Mata Kuliah
    const createdSubmission = await prisma.$transaction(async (tx) => {
      const latestRecord = await tx.pengajuanPengguguran.findFirst({
        where: { periodeId: activePeriode.id },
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
      const nomorPengajuan = `PG-${activePeriode.semester}-${serial}`
      const firstCourse = validatedCourses[0]
      const totalSksSelected = validatedCourses.reduce((sum, c) => sum + (c.sks || 0), 0)
      const summaryKode =
        validatedCourses.length === 1
          ? firstCourse.kodeMatkul
          : `${firstCourse.kodeMatkul} (+${validatedCourses.length - 1} MK)`
      const summaryNama =
        validatedCourses.length === 1
          ? firstCourse.namaMatkul
          : validatedCourses.map((c) => `${c.kodeMatkul} - ${c.namaMatkul}`).join(', ')

      const created = await tx.pengajuanPengguguran.create({
        data: {
          nomorPengajuan,
          periodeId: activePeriode.id,
          pengajuId: null, // Diajukan mandiri oleh mahasiswa
          nim: student.nim,
          namaMahasiswa: student.name,
          prodiCode: officialProdiCode,
          prodiName: prodiInfo?.name || student.prodi,
          mataKuliahId: firstCourse.id,
          kodeMatkul: summaryKode,
          namaMatkul: summaryNama,
          sks: totalSksSelected,
          kategoriMatkul: firstCourse.kategori,
          kurikulum: student.kurikulum || '2024',
          alasan: alasan.trim(),
          lampiranUrl: compressText(lampiranUrl ? String(lampiranUrl) : null),
          lampiranNama: lampiranNama || null,
          signatureData: compressText(String(signatureData)),
          suratPermohonanUrl: compressText(suratPermohonanUrl ? String(suratPermohonanUrl) : null),
          suratPermohonanNama: suratPermohonanNama || null,
          utDaerahSurat: utDaerahSurat ? String(utDaerahSurat).trim() : null,
          masaRegistrasiSurat: masaRegistrasiSurat ? String(masaRegistrasiSurat).trim() : null,
          kotaSurat: kotaSurat ? String(kotaSurat).trim() : null,
          totalSksDitempuh: typeof totalSksDitempuh === 'number' ? totalSksDitempuh : null,
          ipkSaatPengajuan: ipkSaatPengajuan ? String(ipkSaatPengajuan) : masterStudent?.ipk || null,
          status: 'MENUNGGU_VERIFIKASI_PRODI',
          items: {
            create: validatedCourses.map((course) => ({
              mataKuliahId: course.id,
              kodeMatkul: course.kodeMatkul,
              namaMatkul: course.namaMatkul,
              sks: course.sks,
              grade: course.grade || null,
              kategoriMatkul: course.kategori,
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
          actorId: student.nim,
          actorName: student.name,
          actorRole: 'Mahasiswa',
          catatan: `Pengajuan pengguguran (${validatedCourses.map((c) => c.kodeMatkul).join(', ')}) diajukan mandiri melalui Portal Mahasiswa.`,
          action: 'SUBMIT',
        },
      })

      return created
    })

    const codesStr = validatedCourses.map((c) => c.kodeMatkul).join(', ')
    await createAuditLog(
      `Mahasiswa ${student.nim} mengajukan pengguguran (${createdSubmission.nomorPengajuan}) ${validatedCourses.length} MK: ${codesStr}`,
      req
    )

    return NextResponse.json(
      {
        success: true,
        message: `Pengajuan ${createdSubmission.nomorPengajuan} untuk ${validatedCourses.length} mata kuliah berhasil dikirim ke Program Studi.`,
        count: validatedCourses.length,
        data: createdSubmission,
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('Error submitting student pengguguran:', error)
    return NextResponse.json(
      { error: 'Terjadi kendala saat menyimpan pengajuan. Silakan coba kembali.' },
      { status: 500 }
    )
  }
}


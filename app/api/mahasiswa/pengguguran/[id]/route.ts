import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyStudentToken, STUDENT_COOKIE } from '@/lib/auth'
import { computeParentStatus } from '@/lib/pengguguran-status'
import { compressText, decompressText } from '@/lib/db-compress'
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
  return prisma.mahasiswa.findUnique({ where: { nim } })
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const student = await getAuthenticatedStudent(req)
    if (!student) {
      return NextResponse.json({ error: 'Unauthorized: Sesi mahasiswa tidak ditemukan' }, { status: 401 })
    }

    const { id } = params
    const pengajuan = await prisma.pengajuanPengguguran.findUnique({
      where: { id },
      include: {
        periode: true,
        mataKuliah: true,
        items: { orderBy: { kodeMatkul: 'asc' } },
        riwayat: { orderBy: { createdAt: 'asc' } },
      },
    })

    if (!pengajuan) {
      return NextResponse.json({ error: 'Pengajuan tidak ditemukan' }, { status: 404 })
    }

    // PENCEGAHAN IDOR: Mahasiswa hanya boleh melihat pengajuan miliknya sendiri
    if (pengajuan.nim !== student.nim) {
      return NextResponse.json(
        { error: 'Forbidden: Anda tidak memiliki akses untuk melihat pengajuan mahasiswa lain.' },
        { status: 403 }
      )
    }

    const hasMissingGrades = pengajuan.items.some((it) => !it.grade)
    const gradeMap = new Map<string, string>()
    if (hasMissingGrades) {
      try {
        const curr = await AcademicApiService.getStudentCourses({
          nim: pengajuan.nim,
          prodiCode: pengajuan.prodiCode || 'FSIH',
          kurikulum: pengajuan.kurikulum || '2024',
        })
        for (const c of curr.data || []) {
          if (c.kode_mk && c.grade) {
            gradeMap.set(c.kode_mk.split('(')[0].trim().toUpperCase(), c.grade)
          }
        }
      } catch {
        // ignore fallback failure
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ...pengajuan,
        items: pengajuan.items.map((it) => ({
          ...it,
          grade: it.grade || gradeMap.get(it.kodeMatkul.split('(')[0].trim().toUpperCase()) || null,
        })),
        signatureData: decompressText(pengajuan.signatureData),
        suratPermohonanUrl: decompressText(pengajuan.suratPermohonanUrl),
        lampiranUrl: decompressText(pengajuan.lampiranUrl),
      },
    })
  } catch (error) {
    console.error('Error fetching detail student pengajuan:', error)
    return NextResponse.json({ error: 'Gagal memuat detail pengajuan' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const student = await getAuthenticatedStudent(req)
    if (!student) {
      return NextResponse.json({ error: 'Unauthorized: Sesi mahasiswa tidak ditemukan' }, { status: 401 })
    }

    const { id } = params
    const pengajuan = await prisma.pengajuanPengguguran.findUnique({
      where: { id },
      include: { items: true },
    })

    if (!pengajuan) {
      return NextResponse.json({ error: 'Pengajuan tidak ditemukan' }, { status: 404 })
    }

    if (pengajuan.nim !== student.nim) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid' }, { status: 400 })
    }

    if (body.action === 'upload-surat') {
      if (!body.suratPermohonanUrl) {
        return NextResponse.json({ error: 'File surat permohonan wajib diunggah.' }, { status: 400 })
      }
      if (!String(body.suratPermohonanUrl).startsWith('data:application/pdf')) {
        return NextResponse.json({ error: 'File surat permohonan harus berformat PDF.' }, { status: 400 })
      }

      const updated = await prisma.pengajuanPengguguran.update({
        where: { id },
        data: {
          suratPermohonanUrl: compressText(String(body.suratPermohonanUrl)),
          suratPermohonanNama: body.suratPermohonanNama ? String(body.suratPermohonanNama) : 'surat-permohonan-ttd.pdf',
          ...(body.signatureData ? { signatureData: compressText(String(body.signatureData)) } : {}),
        },
        include: {
          periode: true,
          mataKuliah: true,
          items: { orderBy: { kodeMatkul: 'asc' } },
        },
      })

      return NextResponse.json({
        success: true,
        message: 'Surat permohonan bertanda tangan berhasil diunggah.',
        data: {
          ...updated,
          signatureData: decompressText(updated.signatureData),
          suratPermohonanUrl: decompressText(updated.suratPermohonanUrl),
        },
      })
    }

    if (body.action === 'resubmit') {
      if (!body.signatureData || String(body.signatureData).trim().length < 20) {
        return NextResponse.json(
          { error: 'Tanda tangan digital wajib dibubuhkan kembali untuk mengajukan ulang mata kuliah yang ditolak.' },
          { status: 400 }
        )
      }
      if (body.suratPermohonanUrl && !String(body.suratPermohonanUrl).startsWith('data:application/pdf')) {
        return NextResponse.json({ error: 'File surat permohonan harus berformat PDF.' }, { status: 400 })
      }

      const rejectedStatuses = ['DITOLAK_PRODI', 'DITOLAK_AKADEMIK']
      const targetItemIds: string[] = Array.isArray(body.itemIds) ? body.itemIds : []

      const updated = await prisma.$transaction(async (tx) => {
        if (pengajuan.items.length > 0) {
          const itemsToReset = pengajuan.items.filter(
            (it) =>
              rejectedStatuses.includes(it.status) &&
              (targetItemIds.length === 0 || targetItemIds.includes(it.id))
          )

          if (itemsToReset.length === 0) {
            throw new Error('Tidak ada mata kuliah berstatus ditolak yang dapat diajukan kembali.')
          }

          await tx.pengajuanMatkulItem.updateMany({
            where: { id: { in: itemsToReset.map((i) => i.id) } },
            data: {
              status: 'MENUNGGU_VERIFIKASI_PRODI',
              verifikatorProdiId: null,
              verifikatorProdiName: null,
              verifikasiProdiAt: null,
              catatanProdi: null,
              keputusanAkademikId: null,
              keputusanAkademikName: null,
              keputusanAkademikAt: null,
              catatanAkademik: null,
            },
          })

          const refreshedItems = await tx.pengajuanMatkulItem.findMany({
            where: { pengajuanId: id },
          })
          const nextParentStatus = computeParentStatus(refreshedItems.map((i) => i.status))

          const res = await tx.pengajuanPengguguran.update({
            where: { id },
            data: {
              status: nextParentStatus,
              isArchived: false,
              alasan: body.alasan?.trim() ? body.alasan.trim() : pengajuan.alasan,
              signatureData: compressText(String(body.signatureData)),
              ...(body.suratPermohonanUrl
                ? {
                    suratPermohonanUrl: compressText(String(body.suratPermohonanUrl)),
                    suratPermohonanNama: body.suratPermohonanNama || 'surat-permohonan-revisi.pdf',
                  }
                : {}),
            },
            include: {
              periode: true,
              mataKuliah: true,
              items: { orderBy: { kodeMatkul: 'asc' } },
            },
          })

          await tx.riwayatPengguguran.create({
            data: {
              pengajuanId: id,
              statusAwal: pengajuan.status,
              statusAkhir: nextParentStatus,
              actorId: student.nim,
              actorName: student.name,
              actorRole: 'Mahasiswa',
              action: 'AJUKAN_KEMBALI',
              catatan: `Mahasiswa mengajukan kembali ${itemsToReset.length} mata kuliah yang sebelumnya ditolak (${itemsToReset.map((i) => i.kodeMatkul).join(', ')}).`,
            },
          })

          return res
        } else {
          // Legacy single-course submission
          if (!rejectedStatuses.includes(pengajuan.status)) {
            throw new Error('Pengajuan ini tidak berstatus ditolak.')
          }

          const res = await tx.pengajuanPengguguran.update({
            where: { id },
            data: {
              status: 'MENUNGGU_VERIFIKASI_PRODI',
              isArchived: false,
              alasan: body.alasan?.trim() ? body.alasan.trim() : pengajuan.alasan,
              signatureData: compressText(String(body.signatureData)),
              catatanProdi: null,
              catatanAkademik: null,
              ...(body.suratPermohonanUrl
                ? {
                    suratPermohonanUrl: compressText(String(body.suratPermohonanUrl)),
                    suratPermohonanNama: body.suratPermohonanNama || 'surat-permohonan-revisi.pdf',
                  }
                : {}),
            },
            include: {
              periode: true,
              mataKuliah: true,
              items: { orderBy: { kodeMatkul: 'asc' } },
            },
          })

          await tx.riwayatPengguguran.create({
            data: {
              pengajuanId: id,
              statusAwal: pengajuan.status,
              statusAkhir: 'MENUNGGU_VERIFIKASI_PRODI',
              actorId: student.nim,
              actorName: student.name,
              actorRole: 'Mahasiswa',
              action: 'AJUKAN_KEMBALI',
              catatan: `Mahasiswa mengajukan kembali permohonan yang sebelumnya ditolak.`,
            },
          })

          return res
        }
      })

      return NextResponse.json({
        success: true,
        message: 'Pengajuan kembali berhasil dikirim ke Program Studi untuk ditinjau ulang.',
        data: updated,
      })
    }

    return NextResponse.json({ error: 'Aksi tidak dikenali' }, { status: 400 })
  } catch (error: any) {
    console.error('Error updating student pengajuan:', error)
    return NextResponse.json({ error: error?.message || 'Gagal memperbarui pengajuan' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const student = await getAuthenticatedStudent(req)
    if (!student) {
      return NextResponse.json({ error: 'Unauthorized: Sesi mahasiswa tidak ditemukan' }, { status: 401 })
    }

    const { id } = params
    const pengajuan = await prisma.pengajuanPengguguran.findUnique({
      where: { id },
    })

    if (!pengajuan) {
      return NextResponse.json({ error: 'Pengajuan tidak ditemukan' }, { status: 404 })
    }

    if (pengajuan.nim !== student.nim) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (pengajuan.status !== 'MENUNGGU_VERIFIKASI_PRODI') {
      return NextResponse.json(
        { error: 'Pengajuan yang sudah diproses Program Studi atau Akademik tidak dapat ditarik.' },
        { status: 400 }
      )
    }

    await prisma.$transaction(async (tx) => {
      await tx.riwayatPengguguran.deleteMany({ where: { pengajuanId: id } })
      await tx.pengajuanMatkulItem.deleteMany({ where: { pengajuanId: id } })
      await tx.pengajuanPengguguran.delete({ where: { id } })
    })

    return NextResponse.json({
      success: true,
      message: `Pengajuan ${pengajuan.nomorPengajuan} berhasil ditarik.`,
    })
  } catch (error: any) {
    console.error('Error withdrawing student pengajuan:', error)
    return NextResponse.json({ error: error?.message || 'Gagal menarik pengajuan' }, { status: 500 })
  }
}


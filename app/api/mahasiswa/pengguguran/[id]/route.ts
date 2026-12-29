import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyStudentToken, STUDENT_COOKIE } from '@/lib/auth'
import { computeParentStatus } from '@/lib/pengguguran-status'
import { compressText, decompressText } from '@/lib/db-compress'
import { enrichPengajuanItemsWithGrades } from '@/lib/pengguguran-grades'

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

    const enrichedItems = await enrichPengajuanItemsWithGrades(pengajuan.items, {
      nim: pengajuan.nim,
      prodiCode: pengajuan.prodiCode,
      kurikulum: pengajuan.kurikulum,
    })

    return NextResponse.json({
      success: true,
      data: {
        ...pengajuan,
        items: enrichedItems,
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
          { error: 'Tanda tangan wajib dibubuhkan kembali untuk mengajukan ulang surat permohonan.' },
          { status: 400 }
        )
      }
      if (body.suratPermohonanUrl && !String(body.suratPermohonanUrl).startsWith('data:application/pdf')) {
        return NextResponse.json({ error: 'File surat permohonan harus berformat PDF.' }, { status: 400 })
      }

      const rejectedStatuses = ['DITOLAK_PRODI', 'DITOLAK_AKADEMIK']

      const updated = await prisma.$transaction(async (tx) => {
        if (pengajuan.items.length > 0) {
          const rejectedItems = pengajuan.items.filter((it) => rejectedStatuses.includes(it.status))
          const approvedItems = pengajuan.items.filter((it) => !rejectedStatuses.includes(it.status))

          if (rejectedItems.length === 0) {
            throw new Error('Tidak ada mata kuliah yang ditolak pada pengajuan ini.')
          }
          if (approvedItems.length === 0) {
            throw new Error('Tidak ada mata kuliah yang disetujui untuk diajukan kembali pada surat permohonan.')
          }

          const nextParentStatus = computeParentStatus(pengajuan.items.map((i) => i.status))
          const firstApproved = approvedItems[0]
          const approvedSks = approvedItems.reduce((sum, c) => sum + (c.sks || 0), 0)
          const summaryKode =
            approvedItems.length === 1
              ? firstApproved.kodeMatkul
              : `${firstApproved.kodeMatkul} (+${approvedItems.length - 1} MK)`
          const summaryNama =
            approvedItems.length === 1
              ? firstApproved.namaMatkul
              : approvedItems.map((c) => `${c.kodeMatkul} - ${c.namaMatkul}`).join(', ')

          const res = await tx.pengajuanPengguguran.update({
            where: { id },
            data: {
              status: nextParentStatus,
              isArchived: false,
              kodeMatkul: summaryKode,
              namaMatkul: summaryNama,
              sks: approvedSks,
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
              catatan: `Mahasiswa mengirim ulang surat permohonan hanya untuk mata kuliah yang disetujui (${approvedItems.map((i) => i.kodeMatkul).join(', ')}). Mata kuliah ditolak (${rejectedItems.map((i) => i.kodeMatkul).join(', ')}) tidak diikutkan.`,
            },
          })

          const riwayatList = await tx.riwayatPengguguran.findMany({
            where: { pengajuanId: id },
            orderBy: { createdAt: 'asc' },
          })

          return { ...res, riwayat: riwayatList }
        } else {
          throw new Error('Tidak ada mata kuliah yang disetujui untuk diajukan kembali.')
        }
      })

      const enrichedItems = await enrichPengajuanItemsWithGrades(updated.items, {
        nim: updated.nim,
        prodiCode: updated.prodiCode,
        kurikulum: updated.kurikulum,
      })

      return NextResponse.json({
        success: true,
        message: 'Surat permohonan revisi (khusus mata kuliah yang disetujui) berhasil dikirim ulang.',
        data: {
          ...updated,
          items: enrichedItems,
          signatureData: decompressText(updated.signatureData),
          suratPermohonanUrl: decompressText(updated.suratPermohonanUrl),
          lampiranUrl: decompressText(updated.lampiranUrl),
        },
      })
    }

    return NextResponse.json({ error: 'Aksi tidak dikenali' }, { status: 400 })
  } catch (error: any) {
    console.error('Error updating student pengajuan:', error)
    const msg = String(error?.message || '')
    const isPrismaOrInternal =
      msg.includes('Prisma') || msg.includes('prisma.') || msg.includes('Invalid `') || msg.length > 180
    return NextResponse.json(
      { error: isPrismaOrInternal || !msg ? 'Terjadi kendala saat memperbarui pengajuan. Silakan coba kembali.' : msg },
      { status: 500 }
    )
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


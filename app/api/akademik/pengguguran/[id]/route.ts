import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { decompressText } from '@/lib/db-compress'
import { AcademicApiService } from '@/lib/academic-api'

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

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = params
    const pengajuan = await prisma.pengajuanPengguguran.findUnique({
      where: { id },
      include: {
        periode: true,
        mataKuliah: true,
        pengaju: { select: { id: true, name: true, email: true } },
        verifikatorProdi: { select: { id: true, name: true, email: true } },
        keputusanAkademikUser: { select: { id: true, name: true, email: true } },
        items: { orderBy: { kodeMatkul: 'asc' } },
        riwayat: {
          orderBy: { createdAt: 'asc' },
        },
      },
    })

    if (!pengajuan) {
      return NextResponse.json({ error: 'Pengajuan tidak ditemukan' }, { status: 404 })
    }

    // Authorization check
    const isSuperAdmin = user.role.slug === 'superadmin'
    const isAkademik = user.role.slug === 'akademik'
    const isKaprodi = user.role.slug === 'kaprodi'

    if (!isSuperAdmin && !isAkademik) {
      if (isKaprodi && user.prodiCode && user.prodiCode !== pengajuan.prodiCode) {
        return NextResponse.json({ error: 'Anda tidak memiliki hak akses pada pengajuan prodi ini' }, { status: 403 })
      }
      if (!isKaprodi && pengajuan.pengajuId !== user.id) {
        return NextResponse.json({ error: 'Forbidden: Anda tidak berwenang melihat pengajuan ini' }, { status: 403 })
      }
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
    console.error('Error fetching detail pengajuan:', error)
    return NextResponse.json({ error: 'Gagal memuat detail pengajuan pengguguran' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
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

    const { id } = params
    const body = await req.json().catch(() => ({}))
    const action = body.action || 'archive' // 'archive' | 'restore'

    const pengajuan = await prisma.pengajuanPengguguran.findUnique({
      where: { id },
    })

    if (!pengajuan) {
      return NextResponse.json({ error: 'Pengajuan tidak ditemukan' }, { status: 404 })
    }

    if (action === 'archive') {
      const isFinishedOrRejected =
        ['DISETUJUI_AKADEMIK', 'DITOLAK_PRODI', 'DITOLAK_AKADEMIK'].includes(pengajuan.status) || isSuperAdmin

      if (!isFinishedOrRejected) {
        return NextResponse.json(
          {
            error:
              'Hanya pengajuan yang sudah berstatus selesai disetujui atau ditolak yang dapat dipindahkan ke arsip.',
          },
          { status: 400 }
        )
      }

      await prisma.$transaction([
        prisma.pengajuanPengguguran.update({
          where: { id },
          data: {
            isArchived: true,
            archivedAt: new Date(),
            archivedById: user.id,
            archivedByName: user.name,
          },
        }),
        prisma.riwayatPengguguran.create({
          data: {
            pengajuanId: id,
            statusAwal: pengajuan.status,
            statusAkhir: pengajuan.status,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role.slug,
            action: 'ARSIPKAN',
            catatan: body.notes || 'Pengajuan dipindahkan ke menu Arsip oleh petugas',
          },
        }),
      ])

      return NextResponse.json({
        success: true,
        message: `Pengajuan ${pengajuan.nomorPengajuan} berhasil dipindahkan ke menu Arsip. Riwayat pengajuan mahasiswa tetap tersimpan aman.`,
      })
    }

    if (action === 'restore') {
      await prisma.$transaction([
        prisma.pengajuanPengguguran.update({
          where: { id },
          data: {
            isArchived: false,
            archivedAt: null,
            archivedById: null,
            archivedByName: null,
          },
        }),
        prisma.riwayatPengguguran.create({
          data: {
            pengajuanId: id,
            statusAwal: pengajuan.status,
            statusAkhir: pengajuan.status,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role.slug,
            action: 'PULIHKAN',
            catatan: body.notes || 'Pengajuan dipulihkan dari arsip ke daftar aktif',
          },
        }),
      ])

      return NextResponse.json({
        success: true,
        message: `Pengajuan ${pengajuan.nomorPengajuan} berhasil dipulihkan ke daftar aktif.`,
      })
    }

    return NextResponse.json({ error: 'Aksi tidak valid' }, { status: 400 })
  } catch (error: any) {
    console.error('Error modifying archive status:', error)
    return NextResponse.json({ error: error?.message || 'Gagal mengubah status arsip' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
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

    const { id } = params
    const pengajuan = await prisma.pengajuanPengguguran.findUnique({ where: { id } })
    if (!pengajuan) {
      return NextResponse.json({ error: 'Pengajuan tidak ditemukan' }, { status: 404 })
    }

    const isPermanent = req.nextUrl.searchParams.get('permanent') === 'true' || pengajuan.isArchived

    if (isPermanent) {
      if (!pengajuan.isArchived && !isSuperAdmin) {
        return NextResponse.json(
          { error: 'Pengajuan harus dipindahkan ke Arsip terlebih dahulu sebelum dihapus permanen.' },
          { status: 400 }
        )
      }

      await prisma.pengajuanPengguguran.delete({ where: { id } })

      return NextResponse.json({
        success: true,
        message: `Pengajuan ${pengajuan.nomorPengajuan} berhasil dihapus secara permanen dari arsip.`,
      })
    }

    const isFinishedOrRejected =
      ['DISETUJUI_AKADEMIK', 'DITOLAK_PRODI', 'DITOLAK_AKADEMIK'].includes(pengajuan.status) || isSuperAdmin

    if (!isFinishedOrRejected) {
      return NextResponse.json(
        {
          error:
            'Hanya pengajuan yang sudah berstatus selesai atau ditolak yang dapat diarsipkan dari daftar aktif.',
        },
        { status: 400 }
      )
    }

    await prisma.$transaction([
      prisma.pengajuanPengguguran.update({
        where: { id },
        data: {
          isArchived: true,
          archivedAt: new Date(),
          archivedById: user.id,
          archivedByName: user.name,
        },
      }),
      prisma.riwayatPengguguran.create({
        data: {
          pengajuanId: id,
          statusAwal: pengajuan.status,
          statusAkhir: pengajuan.status,
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role.slug,
          action: 'ARSIPKAN',
          catatan: 'Pengajuan dipindahkan ke Arsip oleh petugas',
        },
      }),
    ])

    return NextResponse.json({
      success: true,
      message: `Pengajuan ${pengajuan.nomorPengajuan} berhasil dipindahkan ke menu Arsip. Riwayat pengajuan mahasiswa tetap tersimpan aman.`,
    })
  } catch (error: any) {
    console.error('Error in DELETE pengajuan:', error)
    return NextResponse.json({ error: error?.message || 'Gagal menghapus pengajuan' }, { status: 500 })
  }
}



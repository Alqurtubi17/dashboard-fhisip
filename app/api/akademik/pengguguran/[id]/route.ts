import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { decompressText } from '@/lib/db-compress'
import { enrichPengajuanItemsWithGrades } from '@/lib/pengguguran-grades'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { getSafeErrorMessage } from '@/lib/error-utils'
import { computeParentStatus } from '@/lib/pengguguran-status'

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
      if (isKaprodi && user.prodiCode) {
        const userProdi = resolveProdiInfo(user.prodiCode)?.officialCode || user.prodiCode.toUpperCase()
        const itemProdi = resolveProdiInfo(pengajuan.prodiCode)?.officialCode || pengajuan.prodiCode.toUpperCase()
        if (userProdi !== itemProdi) {
          return NextResponse.json({ error: 'Anda tidak memiliki hak akses pada pengajuan prodi ini' }, { status: 403 })
        }
      }
      if (!isKaprodi && pengajuan.pengajuId !== user.id) {
        return NextResponse.json({ error: 'Forbidden: Anda tidak berwenang melihat pengajuan ini' }, { status: 403 })
      }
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

    if (action === 'revert-prodi') {
      if (!isKaprodi && !isSuperAdmin) {
        return NextResponse.json(
          { error: 'Hanya Program Studi atau Administrator yang berhak membatalkan verifikasi Prodi.' },
          { status: 403 }
        )
      }
      if (isKaprodi && user.prodiCode) {
        const userProdi = resolveProdiInfo(user.prodiCode)?.officialCode || user.prodiCode.toUpperCase()
        const itemProdi = resolveProdiInfo(pengajuan.prodiCode)?.officialCode || pengajuan.prodiCode.toUpperCase()
        if (userProdi !== itemProdi) {
          return NextResponse.json({ error: 'Anda tidak memiliki hak akses pada pengajuan prodi ini' }, { status: 403 })
        }
      }

      const itemId = body.itemId ? String(body.itemId) : undefined

      await prisma.$transaction(async (tx) => {
        const items = await tx.pengajuanMatkulItem.findMany({ where: { pengajuanId: id } })
        if (items.length > 0) {
          const targetWhere = itemId
            ? { id: itemId, pengajuanId: id, status: { in: ['DISETUJUI_PRODI', 'DITOLAK_PRODI'] as any } }
            : { pengajuanId: id, status: { in: ['DISETUJUI_PRODI', 'DITOLAK_PRODI'] as any } }

          const updatedCount = await tx.pengajuanMatkulItem.updateMany({
            where: targetWhere,
            data: {
              status: 'MENUNGGU_VERIFIKASI_PRODI',
              verifikatorProdiId: null,
              verifikatorProdiName: null,
              verifikasiProdiAt: null,
              catatanProdi: null,
            },
          })

          if (updatedCount.count === 0) {
            throw new Error('Tidak ada keputusan Prodi yang dapat dibatalkan.')
          }

          const refreshed = await tx.pengajuanMatkulItem.findMany({ where: { pengajuanId: id } })
          const nextParentStatus = computeParentStatus(refreshed.map((i) => i.status))
          const stillHasProdiDecision = refreshed.some((i) => i.status !== 'MENUNGGU_VERIFIKASI_PRODI')

          await tx.pengajuanPengguguran.update({
            where: { id },
            data: {
              status: nextParentStatus,
              isArchived: false,
              archivedAt: null,
              archivedById: null,
              archivedByName: null,
              ...(!stillHasProdiDecision
                ? {
                    verifikatorProdiId: null,
                    verifikatorProdiName: null,
                    verifikasiProdiAt: null,
                    catatanProdi: null,
                  }
                : {}),
            },
          })

          if (!stillHasProdiDecision) {
            await tx.riwayatPengguguran.deleteMany({
              where: {
                pengajuanId: id,
                action: { in: ['VERIFIKASI_PRODI_SETUJU', 'VERIFIKASI_PRODI_TOLAK'] },
              },
            })
          }
        } else {
          if (pengajuan.status !== 'DISETUJUI_PRODI' && pengajuan.status !== 'DITOLAK_PRODI') {
            throw new Error('Keputusan Prodi tidak dapat dibatalkan pada status saat ini.')
          }
          await tx.pengajuanPengguguran.update({
            where: { id },
            data: {
              status: 'MENUNGGU_VERIFIKASI_PRODI',
              isArchived: false,
              archivedAt: null,
              archivedById: null,
              archivedByName: null,
              verifikatorProdiId: null,
              verifikatorProdiName: null,
              verifikasiProdiAt: null,
              catatanProdi: null,
            },
          })
          await tx.riwayatPengguguran.deleteMany({
            where: {
              pengajuanId: id,
              action: { in: ['VERIFIKASI_PRODI_SETUJU', 'VERIFIKASI_PRODI_TOLAK'] },
            },
          })
        }
      })

      return NextResponse.json({
        success: true,
        message: 'Keputusan verifikasi Program Studi berhasil dibatalkan.',
      })
    }

    if (action === 'revert-akademik') {
      if (!isAkademik && !isSuperAdmin) {
        return NextResponse.json(
          { error: 'Hanya Bagian Akademik atau Administrator yang berhak membatalkan keputusan Akademik.' },
          { status: 403 }
        )
      }

      const itemId = body.itemId ? String(body.itemId) : undefined

      await prisma.$transaction(async (tx) => {
        const items = await tx.pengajuanMatkulItem.findMany({ where: { pengajuanId: id } })
        if (items.length > 0) {
          const targetWhere = itemId
            ? { id: itemId, pengajuanId: id, status: { in: ['DISETUJUI_AKADEMIK', 'DITOLAK_AKADEMIK'] as any } }
            : { pengajuanId: id, status: { in: ['DISETUJUI_AKADEMIK', 'DITOLAK_AKADEMIK'] as any } }

          const updatedCount = await tx.pengajuanMatkulItem.updateMany({
            where: targetWhere,
            data: {
              status: 'DISETUJUI_PRODI',
              keputusanAkademikId: null,
              keputusanAkademikName: null,
              keputusanAkademikAt: null,
              catatanAkademik: null,
            },
          })

          if (updatedCount.count === 0) {
            throw new Error('Tidak ada keputusan Akademik yang dapat dibatalkan.')
          }

          const refreshed = await tx.pengajuanMatkulItem.findMany({ where: { pengajuanId: id } })
          const nextParentStatus = computeParentStatus(refreshed.map((i) => i.status))
          const stillHasAkademikDecision = refreshed.some(
            (i) => i.status === 'DISETUJUI_AKADEMIK' || i.status === 'DITOLAK_AKADEMIK'
          )

          await tx.pengajuanPengguguran.update({
            where: { id },
            data: {
              status: nextParentStatus,
              isArchived: false,
              archivedAt: null,
              archivedById: null,
              archivedByName: null,
              ...(!stillHasAkademikDecision
                ? {
                    keputusanAkademikId: null,
                    keputusanAkademikName: null,
                    keputusanAkademikAt: null,
                    catatanAkademik: null,
                  }
                : {}),
            },
          })

          if (!stillHasAkademikDecision) {
            await tx.riwayatPengguguran.deleteMany({
              where: {
                pengajuanId: id,
                action: { in: ['AKADEMIK_SETUJU', 'AKADEMIK_TOLAK'] },
              },
            })
          }
        } else {
          if (pengajuan.status !== 'DISETUJUI_AKADEMIK' && pengajuan.status !== 'DITOLAK_AKADEMIK') {
            throw new Error('Keputusan Akademik tidak dapat dibatalkan pada status saat ini.')
          }
          await tx.pengajuanPengguguran.update({
            where: { id },
            data: {
              status: 'DISETUJUI_PRODI',
              isArchived: false,
              archivedAt: null,
              archivedById: null,
              archivedByName: null,
              keputusanAkademikId: null,
              keputusanAkademikName: null,
              keputusanAkademikAt: null,
              catatanAkademik: null,
            },
          })
          await tx.riwayatPengguguran.deleteMany({
            where: {
              pengajuanId: id,
              action: { in: ['AKADEMIK_SETUJU', 'AKADEMIK_TOLAK'] },
            },
          })
        }
      })

      return NextResponse.json({
        success: true,
        message: 'Keputusan Bagian Akademik berhasil dibatalkan dan pengajuan dikembalikan ke antrean aktif.',
      })
    }

    return NextResponse.json({ error: 'Aksi tidak valid' }, { status: 400 })
  } catch (error: any) {
    console.error('Error modifying archive status:', error)
    return NextResponse.json({ error: getSafeErrorMessage(error, 'Gagal mengubah status arsip. Silakan coba kembali.') }, { status: 500 })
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
    return NextResponse.json({ error: getSafeErrorMessage(error, 'Gagal menghapus pengajuan. Silakan coba kembali.') }, { status: 500 })
  }
}



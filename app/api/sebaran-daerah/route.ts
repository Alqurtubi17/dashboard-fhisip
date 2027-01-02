import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { UT_DAERAH_BY_CODE, UT_DAERAH_GEO } from '@/lib/ut-daerah-geo'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const masa = searchParams.get('masa')?.trim() || '20261'
    const fakultas = searchParams.get('fakultas')?.trim().toUpperCase() || 'ALL'
    const prodi = searchParams.get('prodi')?.trim().toUpperCase() || 'ALL'
    const search = searchParams.get('search')?.trim().toLowerCase() || ''

    // Ambil seluruh baris pada masa terpilih via queryRaw agar kolom fakultas selalu terbaca meski Prisma Client belum restart
    const allMasaRows = await prisma.$queryRawUnsafe<
      Array<{
        id: string
        masa: string
        fakultasCode: string
        fakultasName: string
        kodeUpbjj: string
        namaUpbjj: string
        prodiCode: string
        prodiName: string
        aktifCount: number
        nonAktifCount: number
        belumRegCount: number
        belumBayarCount: number
        totalCount: number
        syncedAt: Date
      }>
    >(
      `SELECT "id", "masa", "fakultasCode", "fakultasName", "kodeUpbjj", "namaUpbjj", "prodiCode", "prodiName", "aktifCount", "nonAktifCount", "belumRegCount", "belumBayarCount", "totalCount", "syncedAt"
       FROM "sebaran_ut_daerah"
       WHERE "masa" = $1
       ORDER BY "totalCount" DESC, "namaUpbjj" ASC`,
      masa
    )

    const fakultasMap = new Map<string, { code: string; name: string; totalCount: number }>()
    const prodiOptionMap = new Map<
      string,
      { code: string; name: string; fakultasCode: string; totalCount: number }
    >()

    for (const r of allMasaRows) {
      const fCode = r.fakultasCode || 'UT'
      const fName = r.fakultasName || 'Universitas Terbuka'
      const fEntry = fakultasMap.get(fCode) || {
        code: fCode,
        name: fName,
        totalCount: 0,
      }
      fEntry.totalCount += r.totalCount
      fakultasMap.set(fCode, fEntry)

      if (fakultas === 'ALL' || fCode.toUpperCase() === fakultas) {
        const pEntry = prodiOptionMap.get(r.prodiCode) || {
          code: r.prodiCode,
          name: r.prodiName,
          fakultasCode: fCode,
          totalCount: 0,
        }
        pEntry.totalCount += r.totalCount
        prodiOptionMap.set(r.prodiCode, pEntry)
      }
    }

    const rows = allMasaRows.filter((r) => {
      const fCode = (r.fakultasCode || 'UT').toUpperCase()
      if (fakultas !== 'ALL' && fCode !== fakultas) return false
      if (prodi !== 'ALL' && r.prodiCode.toUpperCase() !== prodi) return false
      return true
    })

    const upbjjMap = new Map<
      string,
      {
        kodeUpbjj: string
        namaUpbjj: string
        lat: number
        lng: number
        region: string
        aktifCount: number
        nonAktifCount: number
        belumRegCount: number
        belumBayarCount: number
        totalCount: number
        prodiBreakdown: Array<{
          fakultasCode: string
          prodiCode: string
          prodiName: string
          aktifCount: number
          nonAktifCount: number
          belumRegCount: number
          belumBayarCount: number
          totalCount: number
        }>
      }
    >()

    for (const geo of UT_DAERAH_GEO) {
      upbjjMap.set(geo.kodeUpbjj, {
        kodeUpbjj: geo.kodeUpbjj,
        namaUpbjj: geo.namaUpbjj,
        lat: geo.lat,
        lng: geo.lng,
        region: geo.region,
        aktifCount: 0,
        nonAktifCount: 0,
        belumRegCount: 0,
        belumBayarCount: 0,
        totalCount: 0,
        prodiBreakdown: [],
      })
    }

    let lastSyncedAt: Date | null = null

    for (const r of rows) {
      if (!lastSyncedAt || r.syncedAt > lastSyncedAt) {
        lastSyncedAt = r.syncedAt
      }

      const geo = UT_DAERAH_BY_CODE.get(r.kodeUpbjj)
      let upbjjEntry = upbjjMap.get(r.kodeUpbjj)
      if (!upbjjEntry) {
        upbjjEntry = {
          kodeUpbjj: r.kodeUpbjj,
          namaUpbjj: geo?.namaUpbjj || r.namaUpbjj,
          lat: geo?.lat ?? -6.2088,
          lng: geo?.lng ?? 106.8456,
          region: geo?.region || 'Luar Negeri',
          aktifCount: 0,
          nonAktifCount: 0,
          belumRegCount: 0,
          belumBayarCount: 0,
          totalCount: 0,
          prodiBreakdown: [],
        }
        upbjjMap.set(r.kodeUpbjj, upbjjEntry)
      }

      upbjjEntry.aktifCount += r.aktifCount
      upbjjEntry.nonAktifCount += r.nonAktifCount
      upbjjEntry.belumRegCount += r.belumRegCount
      upbjjEntry.belumBayarCount += r.belumBayarCount
      upbjjEntry.totalCount += r.totalCount
      upbjjEntry.prodiBreakdown.push({
        fakultasCode: r.fakultasCode,
        prodiCode: r.prodiCode,
        prodiName: r.prodiName,
        aktifCount: r.aktifCount,
        nonAktifCount: r.nonAktifCount,
        belumRegCount: r.belumRegCount,
        belumBayarCount: r.belumBayarCount,
        totalCount: r.totalCount,
      })
    }

    let upbjjList = Array.from(upbjjMap.values())
    if (search) {
      upbjjList = upbjjList.filter(
        (u) =>
          u.namaUpbjj.toLowerCase().includes(search) ||
          u.kodeUpbjj.toLowerCase().includes(search) ||
          u.region.toLowerCase().includes(search)
      )
    }

    upbjjList.sort((a, b) => b.totalCount - a.totalCount || a.namaUpbjj.localeCompare(b.namaUpbjj))

    const totals = upbjjList.reduce(
      (acc, u) => {
        acc.aktifCount += u.aktifCount
        acc.nonAktifCount += u.nonAktifCount
        acc.belumRegCount += u.belumRegCount
        acc.belumBayarCount += u.belumBayarCount
        acc.totalCount += u.totalCount
        return acc
      },
      { aktifCount: 0, nonAktifCount: 0, belumRegCount: 0, belumBayarCount: 0, totalCount: 0 }
    )

    return NextResponse.json({
      success: true,
      data: {
        masa,
        fakultas,
        prodi,
        hasData: allMasaRows.length > 0,
        lastSyncedAt,
        totals,
        upbjjList,
        fakultasList: Array.from(fakultasMap.values()).sort((a, b) => b.totalCount - a.totalCount),
        prodiList: Array.from(prodiOptionMap.values()).sort((a, b) => b.totalCount - a.totalCount),
      },
    })
  } catch (error: any) {
    console.error('Error loading sebaran UT Daerah:', error)
    return NextResponse.json(
      { error: 'Gagal memuat data sebaran mahasiswa per UT Daerah.' },
      { status: 500 }
    )
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { UT_DAERAH_BY_CODE, UT_DAERAH_GEO } from '@/lib/ut-daerah-geo'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const masa = searchParams.get('masa')?.trim() || '20261'
    const prodi = searchParams.get('prodi')?.trim().toUpperCase() || 'ALL'
    const search = searchParams.get('search')?.trim().toLowerCase() || ''

    const rows = await prisma.sebaranUtDaerah.findMany({
      where: {
        masa,
        ...(prodi !== 'ALL' ? { prodiCode: prodi } : {}),
      },
      orderBy: [{ totalCount: 'desc' }, { namaUpbjj: 'asc' }],
    })

    // Aggregate per UT Daerah (UPBJJ)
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

    // Seed all known geo UPBJJ entries so the 3D map always shows the Indonesian network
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

    const prodiMap = new Map<
      string,
      {
        prodiCode: string
        prodiName: string
        aktifCount: number
        nonAktifCount: number
        belumRegCount: number
        belumBayarCount: number
        totalCount: number
      }
    >()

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
        prodiCode: r.prodiCode,
        prodiName: r.prodiName,
        aktifCount: r.aktifCount,
        nonAktifCount: r.nonAktifCount,
        belumRegCount: r.belumRegCount,
        belumBayarCount: r.belumBayarCount,
        totalCount: r.totalCount,
      })

      const pEntry = prodiMap.get(r.prodiCode) || {
        prodiCode: r.prodiCode,
        prodiName: r.prodiName,
        aktifCount: 0,
        nonAktifCount: 0,
        belumRegCount: 0,
        belumBayarCount: 0,
        totalCount: 0,
      }
      pEntry.aktifCount += r.aktifCount
      pEntry.nonAktifCount += r.nonAktifCount
      pEntry.belumRegCount += r.belumRegCount
      pEntry.belumBayarCount += r.belumBayarCount
      pEntry.totalCount += r.totalCount
      prodiMap.set(r.prodiCode, pEntry)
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

    const prodiSummary = Array.from(prodiMap.values()).sort((a, b) => b.totalCount - a.totalCount)

    return NextResponse.json({
      success: true,
      data: {
        masa,
        prodi,
        hasData: rows.length > 0,
        lastSyncedAt,
        totals,
        upbjjList,
        prodiSummary,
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

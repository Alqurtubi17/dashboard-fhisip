import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { UT_DAERAH_BY_CODE, UT_DAERAH_GEO } from '@/lib/ut-daerah-geo'

export const dynamic = 'force-dynamic'

const DEGREE_TOKENS = new Set(['S1', 'S2', 'S3', 'D3', 'D4'])

function formatProdiTitleCase(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return ''
      const upper = word.toUpperCase()
      if (DEGREE_TOKENS.has(upper)) return upper
      // Pertahankan singkatan dalam tanda kurung seperti (LAPPIN)
      if (/^\([A-Z0-9-]+\)$/.test(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

function normalizeSebaranProdi(rawCode: string, rawName: string): { code: string; name: string } {
  const code = rawCode.trim().toUpperCase()
  const nameUpper = rawName.trim().toUpperCase()

  // Gabungkan PERPUSTAKAAN DAN SAINS INFORMASI (320) dan S1 Ilmu Perpustakaan (FSIP) menjadi satu
  if (
    code === '320' ||
    code === 'FSIP' ||
    nameUpper.includes('PERPUSTAKAAN DAN SAINS INFORMASI') ||
    nameUpper.includes('ILMU PERPUSTAKAAN')
  ) {
    return {
      code: 'FSIP',
      name: 'S1 Ilmu Perpustakaan',
    }
  }

  return {
    code,
    name: formatProdiTitleCase(rawName),
  }
}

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
      const normProdi = normalizeSebaranProdi(r.prodiCode, r.prodiName)
      const fEntry = fakultasMap.get(fCode) || {
        code: fCode,
        name: fName,
        totalCount: 0,
      }
      fEntry.totalCount += r.totalCount
      fakultasMap.set(fCode, fEntry)

      if (fakultas === 'ALL' || fCode.toUpperCase() === fakultas) {
        const pEntry = prodiOptionMap.get(normProdi.code) || {
          code: normProdi.code,
          name: normProdi.name,
          fakultasCode: fCode,
          totalCount: 0,
        }
        pEntry.totalCount += r.totalCount
        prodiOptionMap.set(normProdi.code, pEntry)
      }
    }

    const rows = allMasaRows.filter((r) => {
      const fCode = (r.fakultasCode || 'UT').toUpperCase()
      const normProdi = normalizeSebaranProdi(r.prodiCode, r.prodiName)
      if (fakultas !== 'ALL' && fCode !== fakultas) return false
      if (prodi !== 'ALL' && normProdi.code.toUpperCase() !== prodi) return false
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

      const normProdi = normalizeSebaranProdi(r.prodiCode, r.prodiName)
      upbjjEntry.aktifCount += r.aktifCount
      upbjjEntry.nonAktifCount += r.nonAktifCount
      upbjjEntry.belumRegCount += r.belumRegCount
      upbjjEntry.belumBayarCount += r.belumBayarCount
      upbjjEntry.totalCount += r.totalCount

      const existingPb = upbjjEntry.prodiBreakdown.find(
        (pb) => pb.prodiCode === normProdi.code && pb.fakultasCode === (r.fakultasCode || 'UT')
      )
      if (existingPb) {
        existingPb.aktifCount += r.aktifCount
        existingPb.nonAktifCount += r.nonAktifCount
        existingPb.belumRegCount += r.belumRegCount
        existingPb.belumBayarCount += r.belumBayarCount
        existingPb.totalCount += r.totalCount
      } else {
        upbjjEntry.prodiBreakdown.push({
          fakultasCode: r.fakultasCode || 'UT',
          prodiCode: normProdi.code,
          prodiName: normProdi.name,
          aktifCount: r.aktifCount,
          nonAktifCount: r.nonAktifCount,
          belumRegCount: r.belumRegCount,
          belumBayarCount: r.belumBayarCount,
          totalCount: r.totalCount,
        })
      }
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

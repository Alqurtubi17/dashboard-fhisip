import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { prisma } from '@/lib/prisma'
import { UT_DAERAH_BY_CODE, normalizeUtDaerah } from '@/lib/ut-daerah-geo'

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
      if (/^\([A-Z0-9-]+\)$/.test(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

function normalizeSebaranProdi(rawCode: string, rawName: string): { code: string; name: string } {
  const code = rawCode.trim().toUpperCase()
  const nameUpper = rawName.trim().toUpperCase()
  if (
    code === '320' ||
    code === 'FSIP' ||
    nameUpper.includes('PERPUSTAKAAN DAN SAINS INFORMASI') ||
    nameUpper.includes('ILMU PERPUSTAKAAN')
  ) {
    return { code: 'FSIP', name: 'S1 Ilmu Perpustakaan' }
  }
  return { code, name: formatProdiTitleCase(rawName) }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const masa = searchParams.get('masa')?.trim() || '20261'
    const fakultas = searchParams.get('fakultas')?.trim().toUpperCase() || 'ALL'
    const prodi = searchParams.get('prodi')?.trim().toUpperCase() || 'ALL'
    const upbjj = searchParams.get('upbjj')?.trim().padStart(2, '0') || ''

    const rawRows = await prisma.$queryRawUnsafe<
      Array<{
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
      }>
    >(
      `SELECT "masa", "fakultasCode", "fakultasName", "kodeUpbjj", "namaUpbjj", "prodiCode", "prodiName", "aktifCount", "nonAktifCount", "belumRegCount", "belumBayarCount", "totalCount"
       FROM "sebaran_ut_daerah"
       WHERE "masa" = $1
         AND ($2 = 'ALL' OR UPPER("fakultasCode") = $2)
       ORDER BY "namaUpbjj" ASC, "totalCount" DESC`,
      masa,
      fakultas
    )

    // Gabungkan prodi yang dinormalisasi (mis. 320 + FSIP -> S1 Ilmu Perpustakaan)
    const mergedMap = new Map<string, (typeof rawRows)[number]>()
    for (const r of rawRows) {
      const geo = normalizeUtDaerah(r.kodeUpbjj, r.namaUpbjj)
      if (upbjj && geo.kodeUpbjj !== upbjj) continue
      const norm = normalizeSebaranProdi(r.prodiCode, r.prodiName)
      if (prodi !== 'ALL' && norm.code !== prodi) continue
      const key = `${geo.kodeUpbjj}|${r.fakultasCode}|${norm.code}`
      const existing = mergedMap.get(key)
      if (existing) {
        existing.aktifCount += r.aktifCount
        existing.nonAktifCount += r.nonAktifCount
        existing.belumRegCount += r.belumRegCount
        existing.belumBayarCount += r.belumBayarCount
        existing.totalCount += r.totalCount
      } else {
        mergedMap.set(key, {
          ...r,
          kodeUpbjj: geo.kodeUpbjj,
          namaUpbjj: geo.namaUpbjj,
          prodiCode: norm.code,
          prodiName: norm.name,
        })
      }
    }

    const mergedRows = Array.from(mergedMap.values()).sort(
      (a, b) => a.namaUpbjj.localeCompare(b.namaUpbjj) || b.totalCount - a.totalCount
    )

    const sheetRows = mergedRows.map((r, idx) => {
      const geo = UT_DAERAH_BY_CODE.get(r.kodeUpbjj)
      return {
        No: idx + 1,
        Masa: r.masa,
        Fakultas: r.fakultasCode,
        'Nama Fakultas': r.fakultasName,
        'UT Daerah': geo?.namaUpbjj || r.namaUpbjj,
        Wilayah: geo?.region || '-',
        'Program Studi': r.prodiName,
        'Mahasiswa Aktif': r.aktifCount,
        'Non-Aktif': r.nonAktifCount,
        'Belum Registrasi': r.belumRegCount,
        'Belum Bayar Registrasi': r.belumBayarCount,
        Total: r.totalCount,
      }
    })

    const ws = XLSX.utils.json_to_sheet(sheetRows)
    ws['!cols'] = [
      { wch: 6 },
      { wch: 10 },
      { wch: 10 },
      { wch: 32 },
      { wch: 24 },
      { wch: 20 },
      { wch: 34 },
      { wch: 16 },
      { wch: 14 },
      { wch: 18 },
      { wch: 22 },
      { wch: 12 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, `Sebaran ${masa}`)
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })

    const upbjjLabel = upbjj
      ? (UT_DAERAH_BY_CODE.get(upbjj)?.namaUpbjj || upbjj).replace(/[^a-zA-Z0-9_-]+/g, '-')
      : 'Semua-Daerah'

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Sebaran-UT-${upbjjLabel}-${masa}.xlsx"`,
      },
    })
  } catch (error) {
    console.error('Error exporting sebaran UT Daerah:', error)
    return NextResponse.json({ error: 'Gagal mengekspor data sebaran.' }, { status: 500 })
  }
}

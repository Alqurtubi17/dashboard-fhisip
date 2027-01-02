import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { prisma } from '@/lib/prisma'
import { UT_DAERAH_BY_CODE } from '@/lib/ut-daerah-geo'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const masa = searchParams.get('masa')?.trim() || '20261'
    const fakultas = searchParams.get('fakultas')?.trim().toUpperCase() || 'ALL'
    const prodi = searchParams.get('prodi')?.trim().toUpperCase() || 'ALL'

    const rows = await prisma.$queryRawUnsafe<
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
         AND ($3 = 'ALL' OR UPPER("prodiCode") = $3)
       ORDER BY "namaUpbjj" ASC, "fakultasCode" ASC, "prodiName" ASC`,
      masa,
      fakultas,
      prodi
    )

    const sheetRows = rows.map((r, idx) => {
      const geo = UT_DAERAH_BY_CODE.get(r.kodeUpbjj)
      return {
        No: idx + 1,
        Masa: r.masa,
        Fakultas: r.fakultasCode,
        'Nama Fakultas': r.fakultasName,
        'Kode UT Daerah': r.kodeUpbjj,
        'Nama UT Daerah': geo?.namaUpbjj || r.namaUpbjj,
        Wilayah: geo?.region || '-',
        'Kode Prodi': r.prodiCode,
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
      { wch: 16 },
      { wch: 24 },
      { wch: 20 },
      { wch: 12 },
      { wch: 28 },
      { wch: 16 },
      { wch: 14 },
      { wch: 18 },
      { wch: 22 },
      { wch: 12 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, `Sebaran ${masa}`)
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Sebaran-UT-Daerah-${masa}-${fakultas}-${prodi}.xlsx"`,
      },
    })
  } catch (error) {
    console.error('Error exporting sebaran UT Daerah:', error)
    return NextResponse.json({ error: 'Gagal mengekspor data sebaran.' }, { status: 500 })
  }
}

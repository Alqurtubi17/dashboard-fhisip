import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import fs from 'fs'
import puppeteer from 'puppeteer-core'
import {
  verifyAccessToken,
  verifyStudentToken,
  ACCESS_COOKIE,
  STUDENT_COOKIE,
} from '@/lib/auth'
import { cleanStudentName } from '@/lib/pengguguran-utils'

function findBrowserExecutable(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean) as string[]

  return candidates.find((p) => fs.existsSync(p))
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function cleanCourseName(name?: string | null): string {
  return (name || '').replace(/\s*\([^)]*\)/g, '').trim()
}

export async function POST(req: NextRequest) {
  let browser: any = null
  try {
    const cookieStore = cookies()
    const staffToken = cookieStore.get(ACCESS_COOKIE)?.value
    const studentToken = cookieStore.get(STUDENT_COOKIE)?.value

    const isAuthorized =
      Boolean(req.headers.get('x-user-id') || req.headers.get('x-student-nim')) ||
      Boolean(staffToken && (await verifyAccessToken(staffToken))) ||
      Boolean(studentToken && (await verifyStudentToken(studentToken)))

    if (!isAuthorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => null)
    if (!body || !body.nim) {
      return NextResponse.json({ error: 'Data formulir tidak lengkap.' }, { status: 400 })
    }

    const nim = String(body.nim).replace(/[^a-zA-Z0-9_-]/g, '')
    const studentName = cleanStudentName(String(body.studentName || ''))
    const prodiName = String(body.prodiName || '')
    const utDaerah = String(body.utDaerah || '').trim() || '........................................................'
    const masaRegistrasi = String(body.masaRegistrasi || '').trim() || '........................................................'
    const kota = String(body.kota || '').trim() || '..............................'
    const nomorPengajuan = body.nomorPengajuan ? String(body.nomorPengajuan) : ''
    const signatureData = body.signatureData ? String(body.signatureData) : ''
    const courses: Array<{ kodeMatkul: string; namaMatkul: string; grade?: string }> = Array.isArray(body.courses)
      ? body.courses
      : []

    const nowWib = new Date(Date.now() + 7 * 3600 * 1000)
    const dd = String(nowWib.getUTCDate()).padStart(2, '0')
    const mm = String(nowWib.getUTCMonth() + 1).padStart(2, '0')
    const yyyy = nowWib.getUTCFullYear()
    const fileDate = `${dd}-${mm}-${yyyy}`
    const fileName = `lampiran-pengguguran-${nim}-${fileDate}.pdf`

    const formattedDate =
      body.tanggal ||
      new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })

    const rowsHtml = courses
      .map(
        (c, idx) => `
      <tr>
        <td style="border:1px solid #000;padding:7px 8px;text-align:center;height:28px;">${idx + 1}</td>
        <td style="border:1px solid #000;padding:7px 8px;text-align:center;">${escapeHtml(c.kodeMatkul || '')}</td>
        <td style="border:1px solid #000;padding:7px 8px;">${escapeHtml(cleanCourseName(c.namaMatkul))}</td>
        <td style="border:1px solid #000;padding:7px 8px;text-align:center;">${escapeHtml(c.grade || '-')}</td>
      </tr>`
      )
      .join('')

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${escapeHtml(fileName)}</title>
          <style>
            @page { size: A4; margin: 22mm 22mm 20mm 22mm; }
            body { font-family: "Calibri", "Carlito", Arial, sans-serif; font-size: 11pt; color: #000; line-height: 1.5; margin: 0; }
            .lampiran { font-weight: bold; font-size: 11pt; margin-bottom: 8px; }
            .title { text-align: center; font-weight: bold; font-size: 12pt; text-transform: uppercase; margin: 6px 0 18px; letter-spacing: 0.3px; }
            .kepada-table td { padding: 1px 0; vertical-align: top; }
            .meta { margin: 12px 0 14px; border-collapse: collapse; }
            .meta td { padding: 2.5px 8px 2.5px 0; vertical-align: top; }
            table.mk { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 10.5pt; }
            table.mk th { border: 1px solid #000; padding: 7px 8px; text-align: center; font-weight: bold; background: #fff; }
            .ttd-wrap { margin-top: 32px; display: flex; justify-content: flex-end; }
            .ttd-box { width: 240px; text-align: left; }
            .ttd-img { height: 70px; margin: 6px 0; display: block; object-fit: contain; }
          </style>
        </head>
        <body>
          <div class="lampiran">Lampiran</div>
          <div class="title">FORMULIR PENGGUGURAN MATA KULIAH</div>
          ${nomorPengajuan ? `<div style="text-align:center;font-size:9.5pt;color:#444;margin-top:-12px;margin-bottom:14px;">No. Pengajuan: ${escapeHtml(nomorPengajuan)}</div>` : ''}

          <table class="kepada-table">
            <tr><td colspan="2">Kepada</td></tr>
            <tr>
              <td style="width:48px;">Yth. :</td>
              <td>
                Dekan Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik (FHISIP)<br/>
                Universitas Terbuka<br/>
                Jl. Cabe Raya, Pamulang<br/>
                Tangerang Selatan 15418
              </td>
            </tr>
          </table>

          <p style="margin-top:18px;margin-bottom:8px;">Yang bertanda tangan di bawah ini:</p>
          <table class="meta">
            <tr><td style="width:140px;">Nama</td><td>: ${escapeHtml(studentName)}</td></tr>
            <tr><td>NIM</td><td>: ${escapeHtml(nim)}</td></tr>
            <tr><td>Program Studi</td><td>: ${escapeHtml(prodiName)}</td></tr>
            <tr><td>UT Daerah</td><td>: ${escapeHtml(utDaerah)}</td></tr>
            <tr><td>Masa Registrasi</td><td>: ${escapeHtml(masaRegistrasi)}</td></tr>
          </table>

          <p style="margin:12px 0 8px;">Mengajukan pengguguran mata kuliah yang pernah saya tempuh untuk memperbaiki IPK, yaitu:</p>

          <table class="mk">
            <thead>
              <tr>
                <th style="width:42px;">No.</th>
                <th style="width:130px;">Kode<br/>Mata Kuliah</th>
                <th>Nama Mata Kuliah</th>
                <th style="width:75px;">Nilai</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <p style="margin-top:14px;">
            Dengan demikian mata kuliah tersebut di atas tidak akan keluar nilainya pada transkrip nilai saya. Untuk keperluan tersebut saya lampirkan 1 lembar fotokopi LKAM.
          </p>
          <p style="margin-top:10px;">
            Demikian permohonan pengguguran mata kuliah saya. Atas perhatian yang diberikan saya mengucapkan terima kasih.
          </p>

          <div class="ttd-wrap">
            <div class="ttd-box">
              <div>${escapeHtml(kota)}, ${escapeHtml(formattedDate)}</div>
              <div>Hormat saya,</div>
              ${signatureData ? `<img src="${signatureData}" class="ttd-img" alt="TTD Mahasiswa" />` : '<div style="height:70px;"></div>'}
              <div style="border-top:1px dotted #000;padding-top:4px;font-weight:bold;">${escapeHtml(studentName)}</div>
              <div style="font-size:10pt;">NIM. ${escapeHtml(nim)}</div>
            </div>
          </div>
        </body>
      </html>
    `

    const execPath = findBrowserExecutable()
    if (!execPath) {
      return NextResponse.json(
        { error: 'Layanan pembuatan PDF belum tersedia di server.' },
        { status: 503 }
      )
    }

    browser = await puppeteer.launch({
      executablePath: execPath,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    })

    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'load' })
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '22mm', right: '22mm', bottom: '20mm', left: '22mm' },
    })

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('Error generating surat PDF:', error)
    return NextResponse.json({ error: 'Gagal membuat file PDF surat permohonan.' }, { status: 500 })
  } finally {
    if (browser) {
      await browser.close().catch(() => {})
    }
  }
}

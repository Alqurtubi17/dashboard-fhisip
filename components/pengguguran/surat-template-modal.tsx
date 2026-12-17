'use client'

import React from 'react'
import { Printer, X, FileText } from 'lucide-react'
import { cleanStudentName } from '@/lib/pengguguran-utils'

interface SuratCourseItem {
  kodeMatkul: string
  namaMatkul: string
  sks: number
}

interface SuratTemplateModalProps {
  open: boolean
  onClose: () => void
  nomorPengajuan?: string
  studentName: string
  nim: string
  prodiName: string
  semester?: number | string
  ipk?: string
  totalSksDitempuh?: number | null
  alasan: string
  courses: SuratCourseItem[]
  signatureData?: string | null
  tanggal?: string
}

export function SuratTemplateModal({
  open,
  onClose,
  nomorPengajuan,
  studentName,
  nim,
  prodiName,
  semester,
  ipk,
  totalSksDitempuh,
  alasan,
  courses,
  signatureData,
  tanggal,
}: SuratTemplateModalProps) {
  if (!open) return null

  const formattedDate =
    tanggal ||
    new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

  const totalSks = courses.reduce((s, c) => s + (c.sks || 0), 0)

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=850,height=950')
    if (!printWindow) return

    const rowsHtml = courses
      .map(
        (c, idx) => `
      <tr>
        <td style="border:1px solid #333;padding:6px 8px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #333;padding:6px 8px;font-family:monospace;">${c.kodeMatkul}</td>
        <td style="border:1px solid #333;padding:6px 8px;">${c.namaMatkul}</td>
        <td style="border:1px solid #333;padding:6px 8px;text-align:center;">${c.sks}</td>
      </tr>`
      )
      .join('')

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Surat Permohonan Pengguguran Mata Kuliah - ${nim}</title>
          <style>
            body { font-family: "Times New Roman", serif; font-size: 12pt; color: #111; line-height: 1.5; margin: 36px 48px; }
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
            .header h2 { margin: 0; font-size: 14pt; text-transform: uppercase; }
            .header p { margin: 2px 0 0; font-size: 10.5pt; }
            .meta td { padding: 3px 8px 3px 0; vertical-align: top; }
            table.mk { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 11pt; }
            table.mk th { border: 1px solid #333; padding: 7px 8px; background: #f3f4f6; text-align: left; }
            .ttd-wrap { margin-top: 32px; display: flex; justify-content: flex-end; }
            .ttd-box { width: 240px; text-align: center; }
            .ttd-img { height: 75px; margin: 6px auto; display: block; object-fit: contain; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>Surat Permohonan Pengguguran Mata Kuliah</h2>
            <p>Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik (FHISIP) &ndash; Universitas Terbuka</p>
            ${nomorPengajuan ? `<p style="font-family:monospace;font-size:10pt;">Nomor: ${nomorPengajuan}</p>` : ''}
          </div>
          <p>Kepada Yth.<br/>Dekan / Ketua Program Studi ${prodiName}<br/>FHISIP Universitas Terbuka<br/>Di Tempat</p>
          <p>Dengan hormat, saya yang bertanda tangan di bawah ini:</p>
          <table class="meta">
            <tr><td style="width:180px;">Nama Lengkap</td><td>: <strong>${cleanStudentName(studentName)}</strong></td></tr>
            <tr><td>NIM</td><td>: ${nim}</td></tr>
            <tr><td>Program Studi</td><td>: ${prodiName}</td></tr>
            ${semester ? `<tr><td>Semester</td><td>: ${semester}</td></tr>` : ''}
            ${totalSksDitempuh !== undefined && totalSksDitempuh !== null ? `<tr><td>Total SKS Ditempuh</td><td>: ${totalSksDitempuh} SKS</td></tr>` : ''}
            ${ipk ? `<tr><td>IPK Terakhir</td><td>: ${ipk}</td></tr>` : ''}
          </table>
          <p>Mengajukan permohonan pengguguran mata kuliah Non-Inti sebagai berikut:</p>
          <table class="mk">
            <thead>
              <tr>
                <th style="width:36px;text-align:center;">No</th>
                <th style="width:120px;">Kode MK</th>
                <th>Nama Mata Kuliah</th>
                <th style="width:60px;text-align:center;">SKS</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr>
                <td colspan="3" style="border:1px solid #333;padding:6px 8px;text-align:right;"><strong>Total SKS Diajukan</strong></td>
                <td style="border:1px solid #333;padding:6px 8px;text-align:center;"><strong>${totalSks}</strong></td>
              </tr>
            </tbody>
          </table>
          <p><strong>Alasan Permohonan:</strong><br/>${alasan}</p>
          <p>Demikian surat permohonan ini saya buat dengan sebenar-benarnya untuk dapat diproses sesuai ketentuan akademik yang berlaku di FHISIP Universitas Terbuka.</p>
          <div class="ttd-wrap">
            <div class="ttd-box">
              <div>${formattedDate}</div>
              <div>Pemohon,</div>
              ${signatureData ? `<img src="${signatureData}" class="ttd-img" alt="TTD Mahasiswa" />` : '<div style="height:75px;"></div>'}
              <div><strong>${cleanStudentName(studentName)}</strong></div>
              <div>NIM. ${nim}</div>
            </div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <div
      className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[9999999] p-4 overflow-y-auto flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#002B49]" />
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Template Surat Permohonan Pengguguran</h3>
              <p className="text-[11px] text-slate-500">Cetak atau simpan sebagai PDF untuk diunggah kembali</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 overflow-y-auto bg-slate-100/70">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs font-serif text-slate-900 text-xs sm:text-[13px] space-y-4 leading-relaxed">
            <div className="text-center border-b-2 border-slate-800 pb-3">
              <h4 className="font-bold text-sm sm:text-base uppercase tracking-wide">
                Surat Permohonan Pengguguran Mata Kuliah
              </h4>
              <p className="text-[11px] text-slate-600">
                Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik (FHISIP) &ndash; Universitas Terbuka
              </p>
              {nomorPengajuan && <p className="font-mono text-[11px] font-bold mt-1">Nomor: {nomorPengajuan}</p>}
            </div>

            <p>
              Kepada Yth.
              <br />
              Ketua Program Studi {prodiName}
              <br />
              FHISIP Universitas Terbuka
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs bg-slate-50/70 p-3 rounded-lg border border-slate-100">
              <div><span className="text-slate-500">Nama:</span> <strong>{cleanStudentName(studentName)}</strong></div>
              <div><span className="text-slate-500">NIM:</span> <strong className="font-mono">{nim}</strong></div>
              <div><span className="text-slate-500">Program Studi:</span> <strong>{prodiName}</strong></div>
              {semester && <div><span className="text-slate-500">Semester:</span> <strong>{semester}</strong></div>}
              {totalSksDitempuh !== undefined && totalSksDitempuh !== null && (
                <div><span className="text-slate-500">SKS Ditempuh:</span> <strong>{totalSksDitempuh} SKS</strong></div>
              )}
              {ipk && <div><span className="text-slate-500">IPK:</span> <strong>{ipk}</strong></div>}
            </div>

            <div>
              <p className="mb-2">Mengajukan permohonan pengguguran mata kuliah Non-Inti sebagai berikut:</p>
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2.5 py-1.5 text-center w-10">No</th>
                    <th className="border border-slate-400 px-2.5 py-1.5 text-left w-28">Kode MK</th>
                    <th className="border border-slate-400 px-2.5 py-1.5 text-left">Nama Mata Kuliah</th>
                    <th className="border border-slate-400 px-2.5 py-1.5 text-center w-14">SKS</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((c, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-400 px-2.5 py-1.5 text-center">{idx + 1}</td>
                      <td className="border border-slate-400 px-2.5 py-1.5 font-mono">{c.kodeMatkul}</td>
                      <td className="border border-slate-400 px-2.5 py-1.5">{c.namaMatkul}</td>
                      <td className="border border-slate-400 px-2.5 py-1.5 text-center">{c.sks}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={3} className="border border-slate-400 px-2.5 py-1.5 text-right">Total SKS Diajukan</td>
                    <td className="border border-slate-400 px-2.5 py-1.5 text-center">{totalSks}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <strong>Alasan Permohonan:</strong>
              <p className="mt-1 italic text-slate-700">&ldquo;{alasan}&rdquo;</p>
            </div>

            <div className="flex justify-end pt-4">
              <div className="w-52 text-center space-y-1">
                <p>{formattedDate}</p>
                <p>Pemohon,</p>
                {signatureData ? (
                  <img src={signatureData} alt="Tanda Tangan Mahasiswa" className="h-16 mx-auto object-contain" />
                ) : (
                  <div className="h-16 border-b border-dashed border-slate-300" />
                )}
                <p className="font-bold">{cleanStudentName(studentName)}</p>
                <p className="font-mono text-[11px]">NIM. {nim}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

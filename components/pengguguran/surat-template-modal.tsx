'use client'

import React, { useState, useEffect } from 'react'
import { Printer, X, FileText, Download, Loader2 } from 'lucide-react'
import { cleanStudentName } from '@/lib/pengguguran-utils'

interface SuratCourseItem {
  kodeMatkul: string
  namaMatkul: string
  sks?: number
  grade?: string
}

interface SuratTemplateModalProps {
  open: boolean
  onClose: () => void
  nomorPengajuan?: string
  studentName: string
  nim: string
  prodiName: string
  utDaerah?: string
  masaRegistrasi?: string
  kota?: string
  semester?: number | string
  ipk?: string
  totalSksDitempuh?: number | null
  alasan?: string
  courses: SuratCourseItem[]
  signatureData?: string | null
  tanggal?: string
  readOnly?: boolean
  viewerRole?: 'student' | 'staff'
  onFieldsChange?: (fields: { utDaerah: string; masaRegistrasi: string; kota: string }) => void
}

export function SuratTemplateModal({
  open,
  onClose,
  nomorPengajuan,
  studentName,
  nim,
  prodiName,
  utDaerah,
  masaRegistrasi,
  kota,
  courses,
  signatureData,
  tanggal,
  readOnly = false,
  viewerRole = 'student',
  onFieldsChange,
}: SuratTemplateModalProps) {
  const [editableUtDaerah, setEditableUtDaerah] = useState(utDaerah || '')
  const [editableMasa, setEditableMasa] = useState(masaRegistrasi || '')
  const [editableKota, setEditableKota] = useState(kota || '')
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  useEffect(() => {
    if (open) {
      setEditableUtDaerah(utDaerah || '')
      setEditableMasa(masaRegistrasi || '')
      setEditableKota(kota || '')
    }
  }, [open, utDaerah, masaRegistrasi, kota])

  if (!open) return null

  const formattedDate =
    tanggal ||
    new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

  const cleanCourseName = (name?: string | null) =>
    (name || '').replace(/\s*\([^)]*\)/g, '').trim()

  const displayCourses = courses.length > 0 ? courses : []

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=850,height=950')
    if (!printWindow) return

    const rowsHtml = displayCourses
      .map((c, idx) => `
      <tr>
        <td style="border:1px solid #000;padding:7px 8px;text-align:center;height:28px;">${idx + 1}</td>
        <td style="border:1px solid #000;padding:7px 8px;text-align:center;">${c.kodeMatkul}</td>
        <td style="border:1px solid #000;padding:7px 8px;">${cleanCourseName(c.namaMatkul)}</td>
        <td style="border:1px solid #000;padding:7px 8px;text-align:center;">${c.grade || '-'}</td>
      </tr>`)
      .join('')

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Formulir Pengguguran Mata Kuliah - ${nim}</title>
          <style>
            @page { size: A4; margin: 22mm 22mm 20mm 22mm; }
            body { font-family: "Calibri", "Carlito", Arial, sans-serif; font-size: 11pt; color: #000; line-height: 1.5; margin: 0; padding: 24px 32px; }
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
            <tr><td style="width:140px;">Nama</td><td>: ${cleanStudentName(studentName)}</td></tr>
            <tr><td>NIM</td><td>: ${nim}</td></tr>
            <tr><td>Program Studi</td><td>: ${prodiName}</td></tr>
            <tr><td>UT Daerah</td><td>: ${editableUtDaerah.trim() || '........................................................'}</td></tr>
            <tr><td>Masa Registrasi</td><td>: ${editableMasa.trim() || '........................................................'}</td></tr>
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
              <div>${editableKota.trim() || '..............................'}, ${formattedDate}</div>
              <div>Hormat saya,</div>
              ${signatureData ? `<img src="${signatureData}" class="ttd-img" alt="TTD Mahasiswa" />` : '<div style="height:70px;"></div>'}
              <div style="border-top:1px dotted #000;padding-top:4px;font-weight:bold;">${cleanStudentName(studentName)}</div>
              <div style="font-size:10pt;">NIM. ${nim}</div>
            </div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  const handleDownloadPdf = async () => {
    try {
      setDownloadingPdf(true)
      const res = await fetch('/api/pengguguran/surat-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomorPengajuan,
          studentName,
          nim,
          prodiName,
          utDaerah: editableUtDaerah.trim(),
          masaRegistrasi: editableMasa.trim(),
          kota: editableKota.trim(),
          courses: displayCourses,
          signatureData,
          tanggal: formattedDate,
        }),
      })

      if (!res.ok) {
        handlePrint()
        return
      }

      const blob = await res.blob()
      const now = new Date()
      const dd = String(now.getDate()).padStart(2, '0')
      const mm = String(now.getMonth() + 1).padStart(2, '0')
      const yyyy = now.getFullYear()
      const cleanNim = String(nim || '').replace(/[^a-zA-Z0-9_-]/g, '')
      const fileName = `lampiran-pengguguran-${cleanNim}-${dd}-${mm}-${yyyy}.pdf`

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      handlePrint()
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <div
      className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[9999999] p-4 overflow-y-auto flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full overflow-hidden border border-slate-200 my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <FileText className="w-5 h-5 text-[#002B49] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm truncate">Lampiran &ndash; Formulir Pengguguran Mata Kuliah</h3>
              <p className="text-[11px] text-slate-500 truncate">
                {viewerRole === 'staff'
                  ? 'Pratinjau dokumen permohonan pengguguran mata kuliah yang diajukan oleh mahasiswa.'
                  : readOnly
                  ? 'Surat permohonan yang telah dikirim tidak dapat diubah. Tarik pengajuan jika ingin merevisi.'
                  : 'Lengkapi bagian yang masih kosong sebelum mengirim atau menyimpan PDF.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {viewerRole === 'student' && (
              <>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition active:scale-95"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>Cetak</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs transition active:scale-95 disabled:opacity-60"
                >
                  {downloadingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{downloadingPdf ? 'Menyimpan...' : 'Simpan PDF'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-7 overflow-y-auto bg-slate-100/80">
          <div className="bg-white border border-slate-300 rounded-lg p-6 sm:p-9 shadow-xs text-slate-900 text-xs sm:text-[13px] space-y-4 leading-relaxed">
            <div className="font-bold text-xs">Lampiran</div>

            <div className="text-center font-bold text-sm uppercase tracking-wide">
              FORMULIR PENGGUGURAN MATA KULIAH
            </div>

            <div className="space-y-0.5 text-xs">
              <div>Kepada</div>
              <div className="flex gap-2">
                <span className="w-10 shrink-0">Yth. :</span>
                <div>
                  <div>Dekan Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik (FHISIP)</div>
                  <div>Universitas Terbuka</div>
                  <div>Jl. Cabe Raya, Pamulang</div>
                  <div>Tangerang Selatan 15418</div>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1 text-xs">
              <p>Yang bertanda tangan di bawah ini:</p>
              <table className="w-full max-w-md">
                <tbody>
                  <tr>
                    <td className="w-32 py-0.5">Nama</td>
                    <td className="py-0.5">: <strong>{cleanStudentName(studentName)}</strong></td>
                  </tr>
                  <tr>
                    <td className="py-0.5">NIM</td>
                    <td className="py-0.5">: {nim}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Program Studi</td>
                    <td className="py-0.5">: {prodiName}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">UT Daerah</td>
                    <td className="py-0.5">
                      {readOnly ? (
                        <span>: {editableUtDaerah.trim() || '-'}</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <span>:</span>
                          <input
                            type="text"
                            value={editableUtDaerah}
                            onChange={(e) => {
                              const val = e.target.value
                              setEditableUtDaerah(val)
                              onFieldsChange?.({ utDaerah: val, masaRegistrasi: editableMasa, kota: editableKota })
                            }}
                            placeholder="Isi UT Daerah (contoh: Jakarta)"
                            className="w-56 sm:w-60 px-1.5 py-0.5 border-b border-dashed border-slate-400 focus:border-blue-600 focus:outline-none bg-blue-50/40 rounded-t text-xs font-sans text-slate-900"
                          />
                        </span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Masa Registrasi</td>
                    <td className="py-0.5">
                      {readOnly ? (
                        <span>: {editableMasa.trim() || '-'}</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <span>:</span>
                          <input
                            type="text"
                            value={editableMasa}
                            onChange={(e) => {
                              const val = e.target.value
                              setEditableMasa(val)
                              onFieldsChange?.({ utDaerah: editableUtDaerah, masaRegistrasi: val, kota: editableKota })
                            }}
                            placeholder="Isi Masa Registrasi (contoh: 20261)"
                            className="w-56 sm:w-60 px-1.5 py-0.5 border-b border-dashed border-slate-400 focus:border-blue-600 focus:outline-none bg-blue-50/40 rounded-t text-xs font-sans text-slate-900"
                          />
                        </span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="space-y-2">
              <p className="text-xs">
                Mengajukan pengguguran mata kuliah yang pernah saya tempuh untuk memperbaiki IPK, yaitu:
              </p>
              <table className="w-full border-collapse border border-slate-800 text-xs">
                <thead>
                  <tr>
                    <th className="border border-slate-800 px-2.5 py-2 text-center w-10 font-bold">No.</th>
                    <th className="border border-slate-800 px-2.5 py-2 text-center w-32 font-bold leading-tight">
                      Kode<br />Mata Kuliah
                    </th>
                    <th className="border border-slate-800 px-2.5 py-2 text-center font-bold">Nama Mata Kuliah</th>
                    <th className="border border-slate-800 px-2.5 py-2 text-center w-20 font-bold">Nilai</th>
                  </tr>
                </thead>
                <tbody>
                  {displayCourses.map((c, idx) => (
                    <tr key={`${c.kodeMatkul}-${idx}`} className="h-7">
                      <td className="border border-slate-800 px-2.5 py-1.5 text-center">{idx + 1}</td>
                      <td className="border border-slate-800 px-2.5 py-1.5 text-center">
                        {c.kodeMatkul}
                      </td>
                      <td className="border border-slate-800 px-2.5 py-1.5">{cleanCourseName(c.namaMatkul)}</td>
                      <td className="border border-slate-800 px-2.5 py-1.5 text-center font-semibold">
                        {c.grade || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs">
              Dengan demikian mata kuliah tersebut di atas tidak akan keluar nilainya pada transkrip nilai saya. Untuk keperluan tersebut saya lampirkan 1 lembar fotokopi LKAM.
            </p>
            <p className="text-xs">
              Demikian permohonan pengguguran mata kuliah saya. Atas perhatian yang diberikan saya mengucapkan terima kasih.
            </p>

            <div className="flex justify-end pt-4 text-xs">
              <div className="w-64 space-y-1">
                {readOnly ? (
                  <p>
                    {editableKota.trim() || '-'}, {formattedDate}
                  </p>
                ) : (
                  <p className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editableKota}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditableKota(val)
                        onFieldsChange?.({ utDaerah: editableUtDaerah, masaRegistrasi: editableMasa, kota: val })
                      }}
                      placeholder="Isi Kota"
                      className="w-32 px-1.5 py-0.5 border-b border-dashed border-slate-400 focus:border-blue-600 focus:outline-none bg-blue-50/40 rounded-t text-xs text-slate-900"
                    />
                    <span>, {formattedDate}</span>
                  </p>
                )}
                <p>Hormat saya,</p>
                {signatureData ? (
                  <img src={signatureData} alt="Tanda Tangan Mahasiswa" className="h-16 object-contain my-1" />
                ) : (
                  <div className="h-16" />
                )}
                <div className="border-t border-dotted border-slate-800 pt-1 font-bold">
                  {cleanStudentName(studentName)}
                </div>
                <div className="font-mono text-[11px]">NIM. {nim}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

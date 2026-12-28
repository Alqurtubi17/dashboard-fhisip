'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  XCircle,
  ShieldCheck,
  Check,
  X,
  Loader2,
  AlertCircle,
  Calendar,
  Building2,
  BookX,
  FileText,
  User,
  Upload,
  RotateCw,
} from 'lucide-react'
import { STATUS_MAP, formatWIBDate } from '@/lib/pengguguran-utils'
import { SignaturePad } from '@/components/pengguguran/signature-pad'
import { SuratTemplateModal } from '@/components/pengguguran/surat-template-modal'

export default function StudentPengguguranDetailPage() {
  const params = useParams()
  const router = useRouter()
  const id = params?.id as string

  const [item, setItem] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  const [uploadingSurat, setUploadingSurat] = useState(false)
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  // Resubmit rejected MK state
  const [resubmitAlasan, setResubmitAlasan] = useState('')
  const [resubmitSignature, setResubmitSignature] = useState<string | null>(null)
  const [resubmitSuratUrl, setResubmitSuratUrl] = useState('')
  const [resubmitSuratNama, setResubmitSuratNama] = useState('')
  const [resubmitting, setResubmitting] = useState(false)

  useEffect(() => {
    document.title = 'Detail Pengajuan | Portal Mahasiswa FHISIP'
  }, [])

  useEffect(() => {
    if (!id) return

    fetch(`/api/mahasiswa/pengguguran/${id}`)
      .then((res) => {
        if (!res.ok) {
          throw new Error('Pengajuan tidak ditemukan atau Anda tidak memiliki akses.')
        }
        return res.json()
      })
      .then((json) => {
        if (json.success) {
          setItem(json.data)
          setResubmitAlasan(json.data.alasan || '')
        } else {
          setError(json.error)
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="py-24 text-center text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-600" />
        <p className="text-xs font-semibold">Memuat detail pengajuan...</p>
      </div>
    )
  }

  if (error || !item) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs inline-flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error || 'Pengajuan tidak ditemukan.'}</span>
        </div>
        <div>
          <Link
            href="/portal-mahasiswa/riwayat"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Riwayat</span>
          </Link>
        </div>
      </div>
    )
  }

  const st = STATUS_MAP[item.status] || {
    label: item.status,
    badgeBg: 'bg-slate-50 text-slate-700',
  }

  const isDitolakProdi = item.status === 'DITOLAK_PRODI'
  const isDitolakAkademik = item.status === 'DITOLAK_AKADEMIK'
  const isDisetujuiProdi = item.status === 'DISETUJUI_PRODI'
  const isDisetujuiAkademik = item.status === 'DISETUJUI_AKADEMIK'
  const isMenungguProdi = item.status === 'MENUNGGU_VERIFIKASI_PRODI'

  const subItems: any[] = Array.isArray(item.items) && item.items.length > 0 ? item.items : []
  const rejectedSubItems = subItems.filter(
    (it) => it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK'
  )
  const canResubmit = rejectedSubItems.length > 0 || isDitolakProdi || isDitolakAkademik

  const handleUploadSuratOnly = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      setNotice({ text: 'File surat permohonan harus berformat PDF.', type: 'error' })
      e.target.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ text: 'Ukuran file surat maksimal 2 MB.', type: 'error' })
      e.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        setUploadingSurat(true)
        const res = await fetch(`/api/mahasiswa/pengguguran/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'upload-surat',
            suratPermohonanUrl: String(reader.result || ''),
            suratPermohonanNama: file.name,
          }),
        })
        const json = await res.json()
        if (json.success) {
          setItem(json.data)
          setNotice({ text: 'Surat permohonan bertanda tangan berhasil diunggah.', type: 'success' })
        } else {
          setNotice({ text: json.error || 'Gagal mengunggah surat.', type: 'error' })
        }
      } catch {
        setNotice({ text: 'Gagal menghubungi server.', type: 'error' })
      } finally {
        setUploadingSurat(false)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleResubmitFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      setNotice({ text: 'File surat permohonan harus berformat PDF.', type: 'error' })
      e.target.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ text: 'Ukuran file surat maksimal 2 MB.', type: 'error' })
      e.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setResubmitSuratUrl(String(reader.result || ''))
      setResubmitSuratNama(file.name)
    }
    reader.readAsDataURL(file)
  }

  const handleResubmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setNotice(null)
    if (!resubmitSignature) {
      setNotice({ text: 'Tanda tangan digital wajib dibubuhkan kembali pada form pengajuan ulang.', type: 'error' })
      return
    }
    try {
      setResubmitting(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resubmit',
          alasan: resubmitAlasan.trim(),
          signatureData: resubmitSignature,
          suratPermohonanUrl: resubmitSuratUrl || undefined,
          suratPermohonanNama: resubmitSuratNama || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setNotice({ text: json.error || 'Gagal mengajukan ulang.', type: 'error' })
        return
      }
      setItem(json.data)
      setResubmitSignature(null)
      setNotice({ text: json.message || 'Pengajuan ulang berhasil dikirim!', type: 'success' })
    } catch {
      setNotice({ text: 'Terjadi kesalahan koneksi saat mengajukan kembali.', type: 'error' })
    } finally {
      setResubmitting(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/portal-mahasiswa/riwayat"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Riwayat Pengajuan</span>
        </Link>
      </div>

      {/* Main Status Header Card */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-extrabold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">
                {item.nomorPengajuan}
              </span>
              <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-semibold border ${st.badgeBg}`}>
                {st.label}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">
              Pengguguran: {item.kodeMatkul} - {item.namaMatkul}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Periode {item.periode?.nama} • Diajukan pada {formatWIBDate(item.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTemplateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Template Surat</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold cursor-pointer transition">
              {uploadingSurat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{item.suratPermohonanUrl ? 'Perbarui Surat (PDF)' : 'Unggah Surat TTD (PDF)'}</span>
              <input type="file" accept=".pdf,application/pdf" onChange={handleUploadSuratOnly} className="hidden" />
            </label>
          </div>
        </div>

        {notice && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Visual Stepper Progress Bar */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Alur Monitoring Persetujuan
          </p>

          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            {/* Step 1: Pengajuan Mahasiswa */}
            <div className="space-y-1.5">
              <div className="w-9 h-9 mx-auto rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-md shadow-emerald-600/20">
                <Check className="w-5 h-5" />
              </div>
              <div className="font-bold text-slate-800 text-[11px] sm:text-xs">1. Pengajuan</div>
              <div className="text-[10px] text-emerald-700 font-semibold">Terkirim</div>
              <div className="text-[9px] text-slate-400 hidden sm:block">{formatWIBDate(item.createdAt)}</div>
            </div>

            {/* Step 2: Verifikasi Prodi */}
            <div className="space-y-1.5">
              <div
                className={`w-9 h-9 mx-auto rounded-full flex items-center justify-center font-bold text-xs shadow-md ${
                  isMenungguProdi
                    ? 'bg-amber-500 text-white animate-pulse shadow-amber-500/20'
                    : isDitolakProdi
                    ? 'bg-rose-600 text-white shadow-rose-600/20'
                    : 'bg-emerald-600 text-white shadow-emerald-600/20'
                }`}
              >
                {isDitolakProdi ? (
                  <X className="w-5 h-5" />
                ) : isMenungguProdi ? (
                  <Clock className="w-5 h-5" />
                ) : (
                  <Check className="w-5 h-5" />
                )}
              </div>
              <div className="font-bold text-slate-800 text-[11px] sm:text-xs">2. Verifikasi Prodi</div>
              <div
                className={`text-[10px] font-semibold ${
                  isMenungguProdi
                    ? 'text-amber-600'
                    : isDitolakProdi
                    ? 'text-rose-600 font-bold'
                    : 'text-emerald-700'
                }`}
              >
                {isMenungguProdi ? 'Menunggu' : isDitolakProdi ? 'Ditolak Prodi' : 'Disetujui Prodi'}
              </div>
              {item.verifikasiProdiAt && (
                <div className="text-[9px] text-slate-400 hidden sm:block">{formatWIBDate(item.verifikasiProdiAt)}</div>
              )}
            </div>

            {/* Step 3: Keputusan Akademik */}
            <div className="space-y-1.5">
              <div
                className={`w-9 h-9 mx-auto rounded-full flex items-center justify-center font-bold text-xs shadow-md ${
                  isDisetujuiProdi
                    ? 'bg-blue-600 text-white animate-pulse shadow-blue-600/20'
                    : isDisetujuiAkademik
                    ? 'bg-emerald-600 text-white shadow-emerald-600/20'
                    : isDitolakAkademik
                    ? 'bg-rose-600 text-white shadow-rose-600/20'
                    : 'bg-slate-200 text-slate-400'
                }`}
              >
                {isDisetujuiAkademik ? (
                  <Check className="w-5 h-5" />
                ) : isDitolakAkademik ? (
                  <X className="w-5 h-5" />
                ) : isDisetujuiProdi ? (
                  <Clock className="w-5 h-5" />
                ) : (
                  <span>3</span>
                )}
              </div>
              <div className="font-bold text-slate-800 text-[11px] sm:text-xs">3. Keputusan Akademik</div>
              <div
                className={`text-[10px] font-semibold ${
                  isDisetujuiAkademik
                    ? 'text-emerald-700'
                    : isDitolakAkademik
                    ? 'text-rose-600 font-bold'
                    : isDisetujuiProdi
                    ? 'text-blue-600'
                    : 'text-slate-400'
                }`}
              >
                {isDisetujuiAkademik
                  ? 'Disetujui'
                  : isDitolakAkademik
                  ? 'Ditolak'
                  : isDisetujuiProdi
                  ? 'Menunggu'
                  : '-'}
              </div>
              {item.keputusanAkademikAt && (
                <div className="text-[9px] text-slate-400 hidden sm:block">{formatWIBDate(item.keputusanAkademikAt)}</div>
              )}
            </div>

            {/* Step 4: Hasil Selesai */}
            <div className="space-y-1.5">
              <div
                className={`w-9 h-9 mx-auto rounded-full flex items-center justify-center font-bold text-xs shadow-md ${
                  isDisetujuiAkademik
                    ? 'bg-emerald-600 text-white shadow-emerald-600/20'
                    : isDitolakProdi || isDitolakAkademik
                    ? 'bg-rose-600 text-white shadow-rose-600/20'
                    : 'bg-slate-200 text-slate-400'
                }`}
              >
                {isDisetujuiAkademik ? (
                  <Check className="w-5 h-5" />
                ) : isDitolakProdi || isDitolakAkademik ? (
                  <X className="w-5 h-5" />
                ) : (
                  <span>4</span>
                )}
              </div>
              <div className="font-bold text-slate-800 text-[11px] sm:text-xs">4. Hasil Akhir</div>
              <div
                className={`text-[10px] font-bold ${
                  isDisetujuiAkademik
                    ? 'text-emerald-700'
                    : isDitolakProdi || isDitolakAkademik
                    ? 'text-rose-600'
                    : 'text-slate-400'
                }`}
              >
                {isDisetujuiAkademik
                  ? 'Sah Digugurkan'
                  : isDitolakProdi || isDitolakAkademik
                  ? 'Ditolak'
                  : 'Dalam Proses'}
              </div>
            </div>
          </div>
        </div>

        {/* Alasan Penolakan Alert (Jika Ditolak) */}
        {(isDitolakProdi || isDitolakAkademik) && (
          <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1.5 animate-in fade-in">
            <div className="flex items-center gap-2 font-bold text-rose-800 text-sm">
              <XCircle className="w-5 h-5 text-rose-600" />
              <span>Pengajuan Ditolak oleh {isDitolakProdi ? 'Program Studi' : 'Bagian Akademik'}</span>
            </div>
            <p className="font-semibold text-rose-950">
              Catatan Alasan Penolakan: &ldquo;{isDitolakProdi ? item.catatanProdi : item.catatanAkademik}&rdquo;
            </p>
          </div>
        )}

        {/* Daftar Mata Kuliah Yang Diajukan (Per Item Status) */}
        {subItems.length > 0 && (
          <div className="space-y-2.5">
            <span className="font-bold text-slate-600 text-xs uppercase tracking-wider block">
              Rincian Mata Kuliah Yang Diajukan ({subItems.length} MK)
            </span>
            <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {subItems.map((it) => {
                const itStatus = STATUS_MAP[it.status] || { label: it.status, badgeBg: 'bg-slate-50 text-slate-700' }
                const itNote = it.status === 'DITOLAK_AKADEMIK' ? it.catatanAkademik : it.catatanProdi
                return (
                  <div key={it.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
                    <div>
                      <div className="font-bold text-slate-900 text-xs">
                        <span className="font-mono">{it.kodeMatkul}</span> &ndash; {it.namaMatkul} ({it.sks} SKS)
                      </div>
                      {itNote && (it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK') && (
                        <div className="text-[11px] text-rose-700 mt-0.5 font-medium">
                          Catatan Penolakan: &ldquo;{itNote}&rdquo;
                        </div>
                      )}
                    </div>
                    <span className={`inline-flex px-2.5 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 w-fit ${itStatus.badgeBg}`}>
                      {itStatus.label}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Ajukan Kembali jika ada MK yang ditolak */}
        {canResubmit && (
          <form onSubmit={handleResubmitSubmit} className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-4 text-xs">
            <div className="flex items-start gap-2.5">
              <RotateCw className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-amber-950 text-sm">Ajukan Kembali Mata Kuliah yang Ditolak</h3>
                <p className="text-amber-800 mt-0.5">
                  Terdapat mata kuliah yang ditolak pada pengajuan ini. Perbarui alasan bila perlu, bubuhkan kembali tanda tangan digital pada form template, lalu kirim ulang untuk ditinjau Program Studi.
                </p>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Alasan Pengajuan Ulang *</label>
              <textarea
                rows={3}
                required
                value={resubmitAlasan}
                onChange={(e) => setResubmitAlasan(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <SignaturePad
              value={resubmitSignature}
              onChange={setResubmitSignature}
              label="Tanda Tangan Digital Mahasiswa (Wajib untuk Pengajuan Ulang) *"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer font-semibold">
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span>{resubmitSuratNama || 'Unggah Surat Revisi (PDF, Opsional)'}</span>
                <input type="file" accept=".pdf,application/pdf" onChange={handleResubmitFile} className="hidden" />
              </label>

              <button
                type="submit"
                disabled={resubmitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-bold shadow-sm transition"
              >
                {resubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Ajukan Kembali ke Prodi</span>
              </button>
            </div>
          </form>
        )}

        {/* Informasi Detail Mata Kuliah & Alasan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
            <span className="font-bold text-slate-400 text-[10px] uppercase tracking-wider block">
              Mata Kuliah Yang Diajukan
            </span>
            <div>
              <span className="text-slate-400 block text-[11px]">Kode & Nama:</span>
              <span className="font-bold text-slate-900 text-sm">
                {item.kodeMatkul} - {item.namaMatkul}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Bobot SKS:</span>
              <span className="font-semibold text-slate-700">{item.sks} SKS</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Kategori:</span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Non-Inti (Dapat Diajukan)
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
            <span className="font-bold text-slate-400 text-[10px] uppercase tracking-wider block">
              Alasan Pengguguran
            </span>
            <p className="text-slate-700 italic bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
              &ldquo;{item.alasan}&rdquo;
            </p>
            {item.lampiranNama && (
              <div className="text-[11px] text-slate-500">
                <strong>Lampiran:</strong> {item.lampiranNama}
              </div>
            )}
          </div>
        </div>
      </div>

      <SuratTemplateModal
        open={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        nomorPengajuan={item.nomorPengajuan}
        studentName={item.namaMahasiswa}
        nim={item.nim}
        prodiName={item.prodiName}
        masaRegistrasi={item.periode?.semester}
        ipk={item.ipkSaatPengajuan}
        totalSksDitempuh={item.totalSksDitempuh}
        alasan={item.alasan}
        courses={
          subItems.length > 0
            ? subItems
                .filter((it) => it.status !== 'DITOLAK_PRODI' && it.status !== 'DITOLAK_AKADEMIK')
                .map((it) => ({ kodeMatkul: it.kodeMatkul, namaMatkul: it.namaMatkul, sks: it.sks }))
            : isDitolakProdi || isDitolakAkademik
            ? []
            : [{ kodeMatkul: item.kodeMatkul, namaMatkul: item.namaMatkul, sks: item.sks }]
        }
        signatureData={resubmitSignature || item.signatureData}
      />
    </div>
  )
}


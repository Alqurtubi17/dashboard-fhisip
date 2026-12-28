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
  const [showWithdrawModal, setShowWithdrawModal] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  // Resubmit rejected MK state
  const [resubmitAlasan, setResubmitAlasan] = useState('')
  const [resubmitSignature, setResubmitSignature] = useState<string | null>(null)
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
    const handleWithdraw = async () => {
    try {
      setWithdrawing(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${item.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) {
        setNotice({ text: json.error || 'Gagal menarik pengajuan.', type: 'error' })
        setShowWithdrawModal(false)
        return
      }
      router.push('/portal-mahasiswa/pengguguran')
    } catch {
      setNotice({ text: 'Terjadi gangguan koneksi saat menarik pengajuan.', type: 'error' })
      setShowWithdrawModal(false)
    } finally {
      setWithdrawing(false)
    }
  }

  return (
      <div className="py-24 text-center text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-600" />
        <p className="text-xs font-semibold">Memuat detail pengajuan...</p>
      </div>
    )
  }

  if (error || !item) {
    const handleWithdraw = async () => {
    try {
      setWithdrawing(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${item.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) {
        setNotice({ text: json.error || 'Gagal menarik pengajuan.', type: 'error' })
        setShowWithdrawModal(false)
        return
      }
      router.push('/portal-mahasiswa/pengguguran')
    } catch {
      setNotice({ text: 'Terjadi gangguan koneksi saat menarik pengajuan.', type: 'error' })
      setShowWithdrawModal(false)
    } finally {
      setWithdrawing(false)
    }
  }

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

  const handleWithdraw = async () => {
    try {
      setWithdrawing(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${item.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) {
        setNotice({ text: json.error || 'Gagal menarik pengajuan.', type: 'error' })
        setShowWithdrawModal(false)
        return
      }
      router.push('/portal-mahasiswa/pengguguran')
    } catch {
      setNotice({ text: 'Terjadi gangguan koneksi saat menarik pengajuan.', type: 'error' })
      setShowWithdrawModal(false)
    } finally {
      setWithdrawing(false)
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="font-bold text-slate-700">No. {item.nomorPengajuan}</span>
              <span className="text-slate-300">&bull;</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                {isDisetujuiAkademik ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                ) : isDitolakProdi || isDitolakAkademik ? (
                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span>{st.label}</span>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Detail Pengajuan Pengguguran
            </h1>
            <p className="text-xs text-slate-500">
              {item.periode?.nama ? `${item.periode.nama} • ` : ''}Diajukan pada {formatWIBDate(item.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isMenungguProdi && (
              <button
                type="button"
                onClick={() => setShowWithdrawModal(true)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap shrink-0 transition active:scale-95"
              >
                <RotateCw className="w-3.5 h-3.5 shrink-0" />
                <span>Tarik Pengajuan</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTemplateModal(true)}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs transition active:scale-95"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Lihat Surat Permohonan</span>
            </button>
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
            Proses Persetujuan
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
              Daftar Mata Kuliah ({subItems.length} Mata Kuliah)
            </span>
            <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {subItems.map((it) => {
                const itStatus = STATUS_MAP[it.status] || { label: it.status, badgeBg: 'bg-slate-50 text-slate-700' }
                const itNote = it.status === 'DITOLAK_AKADEMIK' ? it.catatanAkademik : it.catatanProdi
                const isItemRejected = it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK'
                const isItemApproved = it.status === 'DISETUJUI_AKADEMIK' || it.status === 'DISETUJUI_PRODI'
                const handleWithdraw = async () => {
    try {
      setWithdrawing(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${item.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) {
        setNotice({ text: json.error || 'Gagal menarik pengajuan.', type: 'error' })
        setShowWithdrawModal(false)
        return
      }
      router.push('/portal-mahasiswa/pengguguran')
    } catch {
      setNotice({ text: 'Terjadi gangguan koneksi saat menarik pengajuan.', type: 'error' })
      setShowWithdrawModal(false)
    } finally {
      setWithdrawing(false)
    }
  }

  return (
                  <div key={it.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
                    <div>
                      <div className="font-bold text-slate-900 text-xs">
                        {it.kodeMatkul} &ndash; {it.namaMatkul} <span className="font-normal text-slate-500">({it.sks} SKS)</span>
                      </div>
                      {itNote && isItemRejected && (
                        <div className="text-[11px] text-rose-700 mt-0.5 font-medium">
                          Catatan Penolakan: &ldquo;{itNote}&rdquo;
                        </div>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
                        isItemRejected ? 'text-rose-700' : isItemApproved ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isItemRejected ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : isItemApproved ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>{itStatus.label}</span>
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

            <div className="flex justify-end pt-1">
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

        {/* Informasi Ringkasan & Alasan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl border border-slate-200 space-y-2.5">
            <span className="font-bold text-slate-500 text-[11px] uppercase tracking-wider block">
              Ringkasan Pengajuan
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-400 block text-[11px]">Jumlah Mata Kuliah</span>
                <span className="font-bold text-slate-900 text-sm">
                  {subItems.length > 0 ? subItems.length : 1} Mata Kuliah
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Total Bobot</span>
                <span className="font-bold text-slate-900 text-sm">{item.sks} SKS</span>
              </div>
            </div>
            <div className="pt-1 flex items-center gap-1.5 text-emerald-700 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Kategori Non-Inti</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
            <span className="font-bold text-slate-500 text-[11px] uppercase tracking-wider block">
              Alasan Pengguguran
            </span>
            <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
              {item.alasan}
            </p>
            {item.lampiranNama && (
              <div className="text-[11px] text-slate-500">
                <strong>Berkas Pendukung:</strong> {item.lampiranNama}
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
        utDaerah={item.utDaerahSurat}
        masaRegistrasi={item.masaRegistrasiSurat || item.periode?.semester}
        kota={item.kotaSurat}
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
        readOnly={!canResubmit}
      />

      {showWithdrawModal && (
        <div
          className="fixed inset-0 w-screen h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 flex items-center justify-center"
          onClick={() => !withdrawing && setShowWithdrawModal(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-600 shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Tarik Pengajuan Pengguguran?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Pengajuan <strong>{item.nomorPengajuan}</strong> akan dibatalkan sehingga Anda dapat mengubah data atau surat permohonan dan mengajukannya kembali.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 text-xs">
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                disabled={withdrawing}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleWithdraw}
                disabled={withdrawing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                {withdrawing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Tarik Pengajuan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}


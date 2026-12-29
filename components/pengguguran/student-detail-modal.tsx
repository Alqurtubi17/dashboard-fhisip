'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2,
  Clock,
  XCircle,
  X,
  Check,
  AlertCircle,
  Loader2,
  FileText,
  RotateCw,
} from 'lucide-react'
import { STATUS_MAP, formatWIBDate } from '@/lib/pengguguran-utils'
import { SignaturePad } from '@/components/pengguguran/signature-pad'
import { SuratTemplateModal } from '@/components/pengguguran/surat-template-modal'

interface StudentDetailModalProps {
  open: boolean
  item: any
  onClose: () => void
  onUpdated?: () => void
}

export function StudentDetailModal({ open, item: initialItem, onClose, onUpdated }: StudentDetailModalProps) {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [selectedItem, setSelectedItem] = useState<any>(initialItem)
  const [loadingDetail, setLoadingDetail] = useState(true)
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  const [showWithdrawModal, setShowWithdrawModal] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const [resubmitAlasan, setResubmitAlasan] = useState('')
  const [resubmitSignature, setResubmitSignature] = useState<string | null>(null)
  const [resubmitting, setResubmitting] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open || !initialItem?.id) return
    setSelectedItem(initialItem)
    setLoadingDetail(true)
    setResubmitAlasan(initialItem.alasan || '')
    setResubmitSignature(null)
    setNotice(null)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)

    fetch(`/api/mahasiswa/pengguguran/${initialItem.id}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return
        const json = await res.json()
        if (json.success && json.data) {
          setSelectedItem(json.data)
          setResubmitAlasan(json.data.alasan || '')
        }
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer)
        setLoadingDetail(false)
      })

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, initialItem?.id])

  if (!mounted || !open || !selectedItem) return null

  const st = STATUS_MAP[selectedItem.status] || { label: selectedItem.status }
  const isDitolakProdi = selectedItem.status === 'DITOLAK_PRODI'
  const isDitolakAkademik = selectedItem.status === 'DITOLAK_AKADEMIK'
  const isDisetujuiProdi = selectedItem.status === 'DISETUJUI_PRODI'
  const isDisetujuiAkademik = selectedItem.status === 'DISETUJUI_AKADEMIK'
  const isMenungguProdi = selectedItem.status === 'MENUNGGU_VERIFIKASI_PRODI'
  const subItems: any[] = Array.isArray(selectedItem.items) && selectedItem.items.length > 0 ? selectedItem.items : []
  const rejectedSubItems = subItems.filter(
    (it) => it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK'
  )
  const approvedSubItems = subItems.filter(
    (it) => it.status !== 'DITOLAK_PRODI' && it.status !== 'DITOLAK_AKADEMIK'
  )
  const riwayatList: any[] = Array.isArray(selectedItem.riwayat) ? selectedItem.riwayat : []
  const latestResubmitTime = riwayatList.reduce((max, r) => {
    if (r?.action === 'AJUKAN_KEMBALI') {
      const t = new Date(r.createdAt).getTime() || 0
      return Math.max(max, t)
    }
    return max
  }, 0)
  const latestRejectTime = riwayatList.reduce((max, r) => {
    if (
      String(r?.action || '').includes('TOLAK') ||
      r?.statusAkhir === 'DITOLAK_PRODI' ||
      r?.statusAkhir === 'DITOLAK_AKADEMIK'
    ) {
      const t = new Date(r.createdAt).getTime() || 0
      return Math.max(max, t)
    }
    return max
  }, 0)
  const alreadyResubmitted = latestResubmitTime > 0 && latestResubmitTime >= latestRejectTime
  const canResubmit = rejectedSubItems.length > 0 && approvedSubItems.length > 0 && !alreadyResubmitted

  const handleWithdraw = async () => {
    try {
      setWithdrawing(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${selectedItem.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) {
        setNotice({ text: json.error || 'Gagal menarik pengajuan.', type: 'error' })
        setShowWithdrawModal(false)
        return
      }
      setShowWithdrawModal(false)
      onClose()
      onUpdated?.()
      router.push('/portal-mahasiswa/pengguguran')
    } catch {
      setNotice({ text: 'Terjadi gangguan koneksi saat menarik pengajuan.', type: 'error' })
      setShowWithdrawModal(false)
    } finally {
      setWithdrawing(false)
    }
  }

  const handleResubmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setNotice(null)
    if (!resubmitSignature) {
      setNotice({ text: 'Tanda tangan digital wajib dibubuhkan kembali untuk pengajuan ulang.', type: 'error' })
      return
    }
    try {
      setResubmitting(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${selectedItem.id}`, {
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
      setSelectedItem(json.data)
      setResubmitSignature(null)
      setNotice({ text: json.message || 'Pengajuan ulang berhasil dikirim!', type: 'success' })
      onUpdated?.()
    } catch {
      setNotice({ text: 'Terjadi kesalahan koneksi saat mengajukan kembali.', type: 'error' })
    } finally {
      setResubmitting(false)
    }
  }

  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 w-screen h-screen bg-slate-900/60 backdrop-blur-sm z-[99999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={onClose}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-6xl w-full overflow-hidden border border-slate-200 my-auto max-h-[95vh] flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#00223A] via-[#002B49] to-[#013B63] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-amber-300 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-white text-base leading-tight truncate">
                    Detail Pengajuan Pengguguran
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mt-1">
                    <span className="font-semibold text-amber-300">No. {selectedItem.nomorPengajuan}</span>
                    <span className="text-white/30">&bull;</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isDisetujuiAkademik
                          ? 'text-emerald-300'
                          : isDitolakProdi || isDitolakAkademik
                          ? 'text-rose-300'
                          : 'text-amber-200'
                      }`}
                    >
                      {isDisetujuiAkademik ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : isDitolakProdi || isDitolakAkademik ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>{st.label}</span>
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto text-xs">
              {notice && (
                <div
                  className={`p-3.5 rounded-2xl border font-semibold flex items-center gap-2 ${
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

              {/* Proses Persetujuan */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-2xl px-4 py-3 space-y-2.5">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Proses Persetujuan</p>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="space-y-1">
                    <div className="w-8 h-8 mx-auto rounded-full bg-emerald-600 text-white flex items-center justify-center">
                      <Check className="w-4 h-4" />
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">1. Pengajuan</div>
                    <div className="text-[10px] text-emerald-700 font-semibold">Terkirim</div>
                  </div>

                  <div className="space-y-1">
                    <div
                      className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center ${
                        isMenungguProdi
                          ? 'bg-amber-500 text-white'
                          : isDitolakProdi
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {isDitolakProdi ? <X className="w-4 h-4" /> : isMenungguProdi ? <Clock className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">2. Program Studi</div>
                    <div className="text-[10px] font-semibold text-slate-600">
                      {isMenungguProdi ? 'Menunggu' : isDitolakProdi ? 'Ditolak' : 'Disetujui'}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div
                      className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center ${
                        isDisetujuiProdi
                          ? 'bg-blue-600 text-white'
                          : isDisetujuiAkademik
                          ? 'bg-emerald-600 text-white'
                          : isDitolakAkademik
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200 text-slate-400'
                      }`}
                    >
                      {isDisetujuiAkademik ? <Check className="w-4 h-4" /> : isDitolakAkademik ? <X className="w-4 h-4" /> : isDisetujuiProdi ? <Clock className="w-4 h-4" /> : <span>3</span>}
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">3. Akademik</div>
                    <div className="text-[10px] font-semibold text-slate-600">
                      {isDisetujuiAkademik ? 'Disetujui' : isDitolakAkademik ? 'Ditolak' : isDisetujuiProdi ? 'Menunggu' : '-'}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div
                      className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center ${
                        isDisetujuiAkademik
                          ? 'bg-emerald-600 text-white'
                          : isDitolakProdi || isDitolakAkademik
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200 text-slate-400'
                      }`}
                    >
                      {isDisetujuiAkademik ? <Check className="w-4 h-4" /> : isDitolakProdi || isDitolakAkademik ? <X className="w-4 h-4" /> : <span>4</span>}
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">4. Hasil Akhir</div>
                    <div className="text-[10px] font-semibold text-slate-600">
                      {isDisetujuiAkademik ? 'Sah Digugurkan' : isDitolakProdi || isDitolakAkademik ? 'Ditolak' : 'Dalam Proses'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2-Column Content */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-600 text-[11px] uppercase tracking-wider">
                        Daftar Mata Kuliah ({subItems.length > 0 ? subItems.length : 1} Mata Kuliah &bull; {selectedItem.sks} SKS)
                      </span>
                    </div>
                    {subItems.length > 0 ? (
                      <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                        {subItems.map((it) => {
                          const itStatus = STATUS_MAP[it.status] || { label: it.status }
                          const itNote = it.status === 'DITOLAK_AKADEMIK' ? it.catatanAkademik : it.catatanProdi
                          const isRej = it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK'
                          const isApp = it.status === 'DISETUJUI_AKADEMIK' || it.status === 'DISETUJUI_PRODI'
                          return (
                            <div key={it.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
                              <div>
                                <div className="font-bold text-slate-900">
                                  {it.kodeMatkul} &ndash; {String(it.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}{' '}
                                  <span className="font-normal text-slate-500">({it.sks} SKS)</span>
                                </div>
                                {itNote && isRej && (
                                  <div className="text-[11px] text-rose-700 mt-0.5 font-medium">
                                    Catatan: &ldquo;{itNote}&rdquo;
                                  </div>
                                )}
                              </div>
                              <span
                                className={`inline-flex items-center gap-1.5 font-semibold shrink-0 ${
                                  isRej ? 'text-rose-700' : isApp ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {isRej ? <XCircle className="w-3.5 h-3.5" /> : isApp ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                <span>{itStatus.label}</span>
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="p-3.5 border border-slate-200 rounded-2xl font-bold text-slate-900">
                        {selectedItem.kodeMatkul} &ndash; {String(selectedItem.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}{' '}
                        <span className="font-normal text-slate-500">({selectedItem.sks} SKS)</span>
                      </div>
                    )}
                  </div>

                  {!loadingDetail && canResubmit && (
                    <form onSubmit={handleResubmitSubmit} className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
                      <div className="flex items-start gap-2">
                        <RotateCw className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <h4 className="font-bold text-amber-950 text-sm">Ajukan Kembali Surat Permohonan</h4>
                          <p className="text-amber-800 mt-0.5">
                            Sebagian mata kuliah ditolak. Bubuhkan kembali tanda tangan pada surat permohonan yang hanya memuat mata kuliah disetujui ({approvedSubItems.map((it) => it.kodeMatkul).join(', ')}).
                          </p>
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Alasan Pengguguran *</label>
                        <textarea
                          rows={2}
                          required
                          value={resubmitAlasan}
                          onChange={(e) => setResubmitAlasan(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <SignaturePad
                        value={resubmitSignature}
                        onChange={setResubmitSignature}
                        label="Tanda Tangan Mahasiswa *"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={resubmitting}
                          className="h-9 inline-flex items-center gap-2 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold transition"
                        >
                          {resubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Kirim Ulang Surat Permohonan</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <div className="p-3.5 rounded-2xl border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-500 text-[11px] uppercase tracking-wider block">
                      Informasi Pengajuan
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Periode Akademik</span>
                        <span className="font-semibold text-slate-800">{selectedItem.periode?.nama || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Tanggal Diajukan</span>
                        <span className="font-semibold text-slate-800">{formatWIBDate(selectedItem.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-500 text-[11px] uppercase tracking-wider block">
                      Alasan Pengguguran
                    </span>
                    <p className="text-slate-700 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 leading-relaxed">
                      {selectedItem.alasan}
                    </p>
                    {selectedItem.lampiranNama && (
                      <div className="text-[11px] text-slate-500">
                        <strong>Berkas Pendukung:</strong> {selectedItem.lampiranNama}
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
                    <span className="font-bold text-slate-600 text-[11px] uppercase tracking-wider block">
                      Dokumen Permohonan
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowTemplateModal(true)}
                      className="h-9 w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold transition"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Lihat Surat Permohonan</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div>
                {isMenungguProdi && (
                  <button
                    type="button"
                    onClick={() => setShowWithdrawModal(true)}
                    className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Tarik Pengajuan</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <SuratTemplateModal
        open={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        nomorPengajuan={selectedItem.nomorPengajuan}
        studentName={selectedItem.namaMahasiswa}
        nim={selectedItem.nim}
        prodiName={selectedItem.prodiName}
        utDaerah={selectedItem.utDaerahSurat}
        masaRegistrasi={selectedItem.masaRegistrasiSurat || selectedItem.periode?.semester}
        kota={selectedItem.kotaSurat}
        ipk={selectedItem.ipkSaatPengajuan}
        totalSksDitempuh={selectedItem.totalSksDitempuh}
        alasan={selectedItem.alasan}
        courses={
          subItems.length > 0
            ? subItems
                .filter((it: any) => it.status !== 'DITOLAK_PRODI' && it.status !== 'DITOLAK_AKADEMIK')
                .map((it: any) => ({ kodeMatkul: it.kodeMatkul, namaMatkul: it.namaMatkul, sks: it.sks, grade: it.grade }))
            : isDitolakProdi || isDitolakAkademik
            ? []
            : [{ kodeMatkul: selectedItem.kodeMatkul, namaMatkul: selectedItem.namaMatkul, sks: selectedItem.sks, grade: selectedItem.grade }]
        }
        signatureData={resubmitSignature || selectedItem.signatureData}
        readOnly={!canResubmit}
      />

      {showWithdrawModal && createPortal(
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
                  Pengajuan <strong>{selectedItem.nomorPengajuan}</strong> akan dibatalkan sehingga Anda dapat mengubah data atau surat permohonan dan mengajukannya kembali.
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
        </div>,
        document.body
      )}
    </>
  )
}


'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  History,
  BookX,
  Eye,
  Loader2,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  FileText,
  Calendar,
  RotateCw,
  X,
  Check,
  AlertCircle,
  Filter,
} from 'lucide-react'
import { Pagination } from '@/components/ui/pagination'
import { STATUS_MAP, formatWIBDate } from '@/lib/pengguguran-utils'
import { SignaturePad } from '@/components/pengguguran/signature-pad'
import { SuratTemplateModal } from '@/components/pengguguran/surat-template-modal'

export default function StudentRiwayatPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [totalItems, setTotalItems] = useState(0)
  const [selectedStatus, setSelectedStatus] = useState('ALL')

  // Detail modal state
  const [selectedItem, setSelectedItem] = useState<any>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  const [showWithdrawModal, setShowWithdrawModal] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  // Resubmit state
  const [resubmitAlasan, setResubmitAlasan] = useState('')
  const [resubmitSignature, setResubmitSignature] = useState<string | null>(null)
  const [resubmitting, setResubmitting] = useState(false)

  const fetchSubmissions = async () => {
    try {
      setLoading(true)
      const p = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        status: selectedStatus,
      })
      const res = await fetch(`/api/mahasiswa/pengguguran?${p.toString()}`)
      const json = await res.json()
      if (json.success) {
        setItems(json.data)
        setTotalItems(json.meta.total)
      }
    } catch (err) {
      console.error('Error fetching submissions:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setMounted(true)
    document.title = 'Riwayat Pengajuan | Portal Mahasiswa FHISIP'
  }, [])

  useEffect(() => {
    fetchSubmissions()
  }, [page, pageSize, selectedStatus])

  const openDetailModal = async (item: any) => {
    setSelectedItem(item)
    setResubmitAlasan(item.alasan || '')
    setResubmitSignature(null)
    setNotice(null)
    setShowDetailModal(true)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    try {
      setDetailLoading(true)
      const res = await fetch(`/api/mahasiswa/pengguguran/${item.id}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!res.ok) return
      const json = await res.json()
      if (json.success && json.data) {
        setSelectedItem(json.data)
        setResubmitAlasan(json.data.alasan || '')
      }
    } catch {
      // fallback to list item
    } finally {
      clearTimeout(timer)
      setDetailLoading(false)
    }
  }

  const handleWithdraw = async () => {
    if (!selectedItem) return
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
      setShowDetailModal(false)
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
    if (!selectedItem) return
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
      fetchSubmissions()
    } catch {
      setNotice({ text: 'Terjadi kesalahan koneksi saat mengajukan kembali.', type: 'error' })
    } finally {
      setResubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-[#002B49] flex items-center justify-center font-bold shadow-sm">
              <History className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                Riwayat Pengajuan Pengguguran
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar lengkap seluruh permohonan pengguguran mata kuliah yang pernah Anda ajukan.
              </p>
            </div>
          </div>
        </div>

        <Link
          href="/portal-mahasiswa/pengguguran"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-bold shadow-sm transition active:scale-95"
        >
          <BookX className="w-4 h-4" />
          <span>Buat Pengajuan Baru</span>
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value)
              setPage(1)
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">Semua Status</option>
            <option value="MENUNGGU_VERIFIKASI_PRODI">Menunggu Verifikasi Prodi</option>
            <option value="DISETUJUI_PRODI">Disetujui Prodi</option>
            <option value="DISETUJUI_AKADEMIK">Disetujui Akademik (Selesai)</option>
            <option value="DITOLAK_PRODI">Ditolak Prodi</option>
            <option value="DITOLAK_AKADEMIK">Ditolak Akademik</option>
          </select>
        </div>

        <button
          onClick={() => fetchSubmissions()}
          className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-600" />
            <p className="text-xs font-semibold">Memuat riwayat pengajuan...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-slate-400">
            <BookX className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="font-semibold text-slate-600">Belum ada riwayat pengajuan pengguguran.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[820px]">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5 whitespace-nowrap">No. Pengajuan</th>
                  <th className="px-4 py-3.5">Mata Kuliah</th>
                  <th className="px-4 py-3.5">Periode Akademik</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Tanggal Pengajuan</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3.5">Keterangan</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const st = STATUS_MAP[item.status] || {
                    label: item.status,
                    badgeBg: 'bg-slate-50 text-slate-700',
                  }
                  const subItems: any[] = Array.isArray(item.items) && item.items.length > 0 ? item.items : []
                  const rejectedItems = subItems.filter(
                    (it) => it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK'
                  )
                  const isParentRejected = item.status === 'DITOLAK_PRODI' || item.status === 'DITOLAK_AKADEMIK'
                  const isApproved = item.status === 'DISETUJUI_AKADEMIK' || item.status === 'DISETUJUI_PRODI'
                  const hasRejection = rejectedItems.length > 0 || isParentRejected

                  const rejectionNotes =
                    rejectedItems.length > 0
                      ? rejectedItems
                          .map((it) => `${it.kodeMatkul}: ${it.catatanAkademik || it.catatanProdi || 'Ditolak'}`)
                          .join(' • ')
                      : item.status === 'DITOLAK_AKADEMIK'
                      ? item.catatanAkademik || 'Ditolak Bagian Akademik'
                      : item.status === 'DITOLAK_PRODI'
                      ? item.catatanProdi || 'Ditolak Program Studi'
                      : ''

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition group">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDetailModal(item)}
                          className="inline-flex items-center gap-1.5 font-bold text-[#002B49] hover:text-blue-700 transition"
                        >
                          <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>{item.nomorPengajuan}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        {subItems.length > 0 ? (
                          <div className="space-y-1">
                            {subItems.map((it) => (
                              <div key={it.id} className="text-slate-800 leading-snug">
                                <span className="font-bold text-slate-900">{it.kodeMatkul}</span>{' '}
                                <span className="text-slate-600">
                                  &ndash; {String(it.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                                </span>{' '}
                                <span className="text-[11px] text-slate-400 whitespace-nowrap">({it.sks} SKS)</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-slate-800 leading-snug">
                            <span className="font-bold text-slate-900">{item.kodeMatkul}</span>{' '}
                            <span className="text-slate-600">
                              &ndash; {String(item.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                            </span>{' '}
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">({item.sks} SKS)</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        <div className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{item.periode?.nama || item.periodeId}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{formatWIBDate(item.createdAt)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            isParentRejected
                              ? 'text-rose-700'
                              : isApproved
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {isParentRejected ? (
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                          ) : isApproved ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{st.label}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 max-w-[220px]">
                        {hasRejection ? (
                          <p className="text-[11px] text-rose-700 font-medium leading-snug">
                            {rejectionNotes}
                          </p>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDetailModal(item)}
                          title={hasRejection ? 'Lihat Detail & Ajukan Ulang' : 'Lihat Detail Pengajuan'}
                          className={`w-8 h-8 inline-flex items-center justify-center rounded-xl transition active:scale-95 ${
                            hasRejection
                              ? 'bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#002B49]'
                          }`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={page}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* WIDE MODAL DETAIL PENGAJUAN */}
      {mounted && showDetailModal && selectedItem && createPortal((() => {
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
        const canResubmit = rejectedSubItems.length > 0 || isDitolakProdi || isDitolakAkademik

        return (
          <div
            className="fixed inset-0 w-screen h-screen bg-slate-900/60 backdrop-blur-sm z-[99999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowDetailModal(false)}
          >
            <div
              className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 my-auto max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70 shrink-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-bold text-[#002B49]">No. {selectedItem.nomorPengajuan}</span>
                    <span className="text-slate-300">&bull;</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isDisetujuiAkademik
                          ? 'text-emerald-700'
                          : isDitolakProdi || isDitolakAkademik
                          ? 'text-rose-700'
                          : 'text-amber-700'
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
                  <h3 className="font-bold text-slate-900 text-base mt-0.5">Detail Pengajuan Pengguguran</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 sm:p-6 space-y-5 overflow-y-auto text-xs">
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
                <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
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
                  {/* Left: Daftar MK + Form Resubmit */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-600 text-[11px] uppercase tracking-wider">
                          Daftar Mata Kuliah ({subItems.length > 0 ? subItems.length : 1} Mata Kuliah &bull; {selectedItem.sks} SKS)
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Non-Inti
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

                    {canResubmit && (
                      <form onSubmit={handleResubmitSubmit} className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
                        <div className="flex items-start gap-2">
                          <RotateCw className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <h4 className="font-bold text-amber-950 text-sm">Ajukan Kembali Mata Kuliah yang Ditolak</h4>
                            <p className="text-amber-800 mt-0.5">
                              Perbarui alasan bila perlu dan bubuhkan kembali tanda tangan digital untuk ditinjau Program Studi.
                            </p>
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Alasan Pengajuan Ulang *</label>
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
                          label="Tanda Tangan Digital Mahasiswa *"
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={resubmitting}
                            className="h-9 inline-flex items-center gap-2 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold transition"
                          >
                            {resubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>Ajukan Kembali</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Right: Ringkasan, Alasan, & Surat */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
                      <span className="font-bold text-slate-500 text-[11px] uppercase tracking-wider block">
                        Informasi Pengajuan
                      </span>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Periode Akademik</span>
                        <span className="font-semibold text-slate-800">{selectedItem.periode?.nama || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Tanggal Diajukan</span>
                        <span className="font-semibold text-slate-800">{formatWIBDate(selectedItem.createdAt)}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
                      <span className="font-bold text-slate-500 text-[11px] uppercase tracking-wider block">
                        Alasan Pengguguran
                      </span>
                      <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
                        {selectedItem.alasan}
                      </p>
                      {selectedItem.lampiranNama && (
                        <div className="text-[11px] text-slate-500">
                          <strong>Berkas Pendukung:</strong> {selectedItem.lampiranNama}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                      <span className="font-bold text-slate-600 text-[11px] uppercase tracking-wider block">
                        Dokumen Permohonan
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTemplateModal(true)}
                        disabled={detailLoading}
                        className="h-9 w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold transition disabled:opacity-60"
                      >
                        {detailLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                        <span>{detailLoading ? 'Menyiapkan Surat...' : 'Lihat Surat Permohonan'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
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
                  onClick={() => setShowDetailModal(false)}
                  className="h-9 px-5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )
      })(), document.body)}

      {/* Surat Template Modal */}
      {selectedItem && (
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
            Array.isArray(selectedItem.items) && selectedItem.items.length > 0
              ? selectedItem.items
                  .filter((it: any) => it.status !== 'DITOLAK_PRODI' && it.status !== 'DITOLAK_AKADEMIK')
                  .map((it: any) => ({ kodeMatkul: it.kodeMatkul, namaMatkul: it.namaMatkul, sks: it.sks }))
              : selectedItem.status === 'DITOLAK_PRODI' || selectedItem.status === 'DITOLAK_AKADEMIK'
              ? []
              : [{ kodeMatkul: selectedItem.kodeMatkul, namaMatkul: selectedItem.namaMatkul, sks: selectedItem.sks }]
          }
          signatureData={resubmitSignature || selectedItem.signatureData}
          readOnly={!((Array.isArray(selectedItem.items) && selectedItem.items.some((it: any) => it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK')) || selectedItem.status === 'DITOLAK_PRODI' || selectedItem.status === 'DITOLAK_AKADEMIK')}
        />
      )}

      {/* Konfirmasi Tarik Pengajuan */}
      {mounted && showWithdrawModal && selectedItem && createPortal(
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
    </div>
  )
}


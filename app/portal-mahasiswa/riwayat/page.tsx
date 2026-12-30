'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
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
  Filter,
} from 'lucide-react'
import { Pagination } from '@/components/ui/pagination'
import { STATUS_MAP, formatWIBDate } from '@/lib/pengguguran-utils'
import { StudentDetailModal } from '@/components/pengguguran/student-detail-modal'
import {
  getPortalCache,
  setPortalCache,
  invalidatePortalPengguguranCache,
  PORTAL_CACHE_TTL,
} from '@/lib/portal-cache'

export default function StudentRiwayatPage() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [totalItems, setTotalItems] = useState(0)
  const [selectedStatus, setSelectedStatus] = useState('ALL')
  const [selectedItem, setSelectedItem] = useState<any>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)

  const fetchSubmissions = async (force = false) => {
    const cacheKey = `pengguguran:${page}:${pageSize}:${selectedStatus}`
    const cached = !force ? getPortalCache(cacheKey, PORTAL_CACHE_TTL.submissions) : null
    if (cached?.success) {
      setItems(cached.data)
      setTotalItems(cached.meta.total)
      setLoading(false)
    } else {
      setLoading(true)
    }

    try {
      const p = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        status: selectedStatus,
      })
      const res = await fetch(`/api/mahasiswa/pengguguran?${p.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (json.success) {
        setItems(json.data)
        setTotalItems(json.meta.total)
        setPortalCache(cacheKey, json)
      }
    } catch (err) {
      console.error('Error fetching submissions:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSubmissions()
  }, [page, pageSize, selectedStatus])

  const openDetailModal = (item: any) => {
    setSelectedItem(item)
    setShowDetailModal(true)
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
          <div className="divide-y divide-slate-100 animate-pulse" aria-busy="true" aria-label="Memuat riwayat pengajuan">
            <div className="px-4 py-3.5 bg-slate-50 flex items-center gap-6">
              <div className="h-3 w-28 rounded bg-slate-200" />
              <div className="h-3 w-40 rounded bg-slate-200" />
              <div className="h-3 w-28 rounded bg-slate-200 hidden sm:block" />
              <div className="h-3 w-24 rounded bg-slate-200 ml-auto" />
            </div>
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="px-4 py-4 flex items-center justify-between gap-4">
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-48 rounded bg-slate-200" />
                  <div className="h-3 w-32 rounded bg-slate-100" />
                </div>
                <div className="h-4 w-28 rounded bg-slate-100 hidden md:block" />
                <div className="h-5 w-28 rounded-full bg-slate-200" />
                <div className="h-8 w-20 rounded-xl bg-slate-100" />
              </div>
            ))}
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

      <StudentDetailModal
        open={showDetailModal}
        item={selectedItem}
        onClose={() => setShowDetailModal(false)}
        onUpdated={() => {
          invalidatePortalPengguguranCache()
          void fetchSubmissions(true)
        }}
      />
    </div>
  )
}


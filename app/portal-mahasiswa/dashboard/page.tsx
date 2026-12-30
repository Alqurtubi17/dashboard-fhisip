'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  GraduationCap,
  CalendarClock,
  Clock,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  BookX,
  ArrowRight,
  Eye,
  Loader2,
  AlertCircle,
  Layers,
  FileText,
} from 'lucide-react'
import { STATUS_MAP, formatWIBDate, formatWIBDateShort, cleanStudentName } from '@/lib/pengguguran-utils'
import { StudentDetailModal } from '@/components/pengguguran/student-detail-modal'
import {
  getPortalCache,
  setPortalCache,
  fetchPortalMe,
  prefetchPortalData,
  invalidatePortalPengguguranCache,
  PORTAL_CACHE_TTL,
} from '@/lib/portal-cache'

export default function StudentDashboardPage() {
  const [data, setData] = useState<any>(null)
  const [recentSubmissions, setRecentSubmissions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedItem, setSelectedItem] = useState<any>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)

  const loadDashboard = () => {
    const cachedMe = getPortalCache('me', PORTAL_CACHE_TTL.me)
    const cachedSubs = getPortalCache('pengguguran:1:5:ALL', PORTAL_CACHE_TTL.submissions)

    if (cachedMe?.success) {
      setData(cachedMe)
      if (cachedSubs?.success) {
        setRecentSubmissions(cachedSubs.data)
      }
      setLoading(false)
    }

    Promise.all([
      fetchPortalMe(true),
      fetch('/api/mahasiswa/pengguguran?limit=5', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([meRes, subRes]) => {
        if (meRes?.success) {
          setData(meRes)
        }
        if (subRes?.success) {
          setRecentSubmissions(subRes.data)
          setPortalCache('pengguguran:1:5:ALL', subRes)
        }
        prefetchPortalData()
      })
      .catch((err) => console.error('Dashboard load error:', err))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Memuat dashboard mahasiswa">
        {/* Skeleton Hero Banner */}
        <div className="bg-gradient-to-br from-[#00223A] via-[#002B49] to-[#013B63] p-6 sm:p-7 rounded-2xl border border-white/10 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2.5 flex-1">
            <div className="h-6 w-64 sm:w-80 rounded-lg bg-white/20" />
            <div className="h-4 w-48 sm:w-64 rounded-md bg-white/15" />
          </div>
          <div className="h-10 w-full sm:w-56 rounded-xl bg-amber-400/30 shrink-0" />
        </div>

        {/* Skeleton Timeline Banner */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-200 shrink-0" />
              <div className="space-y-2">
                <div className="h-4 w-56 rounded bg-slate-200" />
                <div className="h-3 w-36 rounded bg-slate-100" />
              </div>
            </div>
            <div className="h-4 w-40 rounded bg-slate-200" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-28 rounded bg-slate-200" />
                  <div className="h-3.5 w-10 rounded bg-slate-200" />
                </div>
                <div className="h-3 w-32 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </div>

        {/* Skeleton Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="w-8 h-8 rounded-lg bg-slate-100" />
              </div>
              <div className="h-7 w-12 rounded bg-slate-200" />
            </div>
          ))}
        </div>

        {/* Skeleton Recent Submissions */}
        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-4 w-44 rounded bg-slate-200" />
              <div className="h-3 w-72 rounded bg-slate-100" />
            </div>
            <div className="h-3.5 w-28 rounded bg-slate-200" />
          </div>
          <div className="divide-y divide-slate-100">
            {[0, 1, 2].map((row) => (
              <div key={row} className="px-4 py-4 flex items-center justify-between gap-4">
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="h-4 w-48 rounded bg-slate-100" />
                <div className="h-4 w-24 rounded bg-slate-100 hidden sm:block" />
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="h-7 w-16 rounded-lg bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const student = data?.student
  const activePeriode = data?.activePeriode
  const stats = data?.stats || { total: 0, menungguProdi: 0, disetujuiProdi: 0, disetujuiAkademik: 0, ditolak: 0 }
  const timeline = activePeriode?.timeline

  return (
    <div className="space-y-6">
      {/* Student Welcome Hero Banner */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#00223A] via-[#002B49] to-[#013B63] text-white p-6 sm:p-7 rounded-2xl border border-white/10 shadow-lg shadow-blue-950/10 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5 relative z-10">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
            Selamat Datang,{' '}
            {cleanStudentName(student?.name)
              .toLowerCase()
              .replace(/\b\w/g, (ch) => ch.toUpperCase())}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-slate-200 font-normal">
            <span>
              NIM <span className="font-semibold text-amber-300">{student?.nim}</span>
            </span>
            <span className="text-white/30">&bull;</span>
            <span>{student?.prodi}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 relative z-10 shrink-0">
          <Link
            href="/portal-mahasiswa/pengguguran"
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold shadow-md transition-all ${
              timeline?.isPengajuanOpen
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-500/20 active:scale-95'
                : 'bg-white/10 text-white/50 cursor-not-allowed border border-white/10'
            }`}
          >
            <BookX className="w-4 h-4 shrink-0" />
            <span>Ajukan Pengguguran Mata Kuliah</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
        </div>
      </div>

      {/* Timeline Schedule Banner */}
      {activePeriode && (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{activePeriode.nama}</h3>
                <p className="text-xs text-slate-500">
                  Tahun Akademik {activePeriode.tahunAkademik}
                </p>
              </div>
            </div>

            {/* Countdown / Stage status */}
            <div className="text-left sm:text-right">
              {timeline?.isPengajuanOpen ? (
                <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span>Pengajuan dibuka ({timeline.daysRemainingPengajuan} hari lagi)</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-slate-500 text-xs font-semibold">
                  <Clock className="w-4 h-4" />
                  <span>Tahap pengajuan telah ditutup</span>
                </div>
              )}
            </div>
          </div>

          {/* Stepper Timeline Visual */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              {
                title: '1. Pengajuan Mahasiswa',
                date: `${formatWIBDateShort(activePeriode.pengajuanStart)} \u2013 ${formatWIBDateShort(activePeriode.pengajuanEnd)}`,
                isOpen: Boolean(timeline?.isPengajuanOpen),
                statusText: timeline?.isPengajuanOpen ? 'Buka' : 'Tutup',
                statusClass: timeline?.isPengajuanOpen ? 'text-emerald-700' : 'text-slate-400',
              },
              {
                title: '2. Verifikasi Program Studi',
                date: `${formatWIBDateShort(activePeriode.verifikasiProdiStart)} \u2013 ${formatWIBDateShort(activePeriode.verifikasiProdiEnd)}`,
                isOpen: Boolean(timeline?.isVerifikasiProdiOpen),
                statusText: timeline?.isVerifikasiProdiOpen ? 'Berjalan' : 'Tutup',
                statusClass: timeline?.isVerifikasiProdiOpen ? 'text-blue-700' : 'text-slate-400',
              },
              {
                title: '3. Keputusan Akademik',
                date: `${formatWIBDateShort(activePeriode.keputusanAkademikStart)} \u2013 ${formatWIBDateShort(activePeriode.keputusanAkademikEnd)}`,
                isOpen: Boolean(timeline?.isKeputusanAkademikOpen),
                statusText: timeline?.isKeputusanAkademikOpen ? 'Berjalan' : 'Tutup',
                statusClass: timeline?.isKeputusanAkademikOpen ? 'text-purple-700' : 'text-slate-400',
              },
              {
                title: '4. Pengumuman Hasil',
                date: formatWIBDateShort(activePeriode.pengumumanDate),
                isOpen: timeline?.currentStage === 'PENGUMUMAN' || timeline?.currentStage === 'SELESAI',
                statusText:
                  timeline?.currentStage === 'PENGUMUMAN' || timeline?.currentStage === 'SELESAI'
                    ? 'Berjalan'
                    : 'Terjadwal',
                statusClass:
                  timeline?.currentStage === 'PENGUMUMAN' || timeline?.currentStage === 'SELESAI'
                    ? 'text-emerald-700'
                    : 'text-slate-500',
              },
            ].map((stage) => (
              <div
                key={stage.title}
                className={`p-3.5 rounded-xl border transition ${
                  stage.isOpen
                    ? 'bg-slate-50/90 border-slate-300 shadow-2xs'
                    : 'bg-slate-50/50 border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{stage.title}</span>
                  <span className={`text-[11px] font-semibold ${stage.statusClass}`}>
                    {stage.statusText}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{stage.date}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {[
          { label: 'Total Pengajuan', val: stats.total, icon: Layers, color: 'text-slate-700 bg-slate-100' },
          { label: 'Menunggu Program Studi', val: stats.menungguProdi, icon: Clock, color: 'text-amber-700 bg-amber-50' },
          { label: 'Disetujui Program Studi', val: stats.disetujuiProdi, icon: CheckCircle2, color: 'text-blue-700 bg-blue-50' },
          { label: 'Disetujui Akademik', val: stats.disetujuiAkademik, icon: ShieldCheck, color: 'text-emerald-700 bg-emerald-50' },
          { label: 'Ditolak', val: stats.ditolak, icon: XCircle, color: 'text-rose-700 bg-rose-50' },
        ].map((s) => (
          <div key={s.label} className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">{s.label}</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{s.val}</p>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${s.color}`}>
              <s.icon className="w-5 h-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Recent Submissions List */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-800 text-sm sm:text-base">Riwayat Pengajuan Terbaru</h2>
            <p className="text-xs text-slate-500">Pantau status permohonan pengguguran mata kuliah yang telah diajukan</p>
          </div>
          <Link
            href="/portal-mahasiswa/riwayat"
            className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
          >
            <span>Lihat Semua Riwayat</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentSubmissions.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <BookX className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="font-semibold text-slate-600">Belum ada pengajuan pengguguran mata kuliah</p>
            <p className="text-xs text-slate-400 mt-1">
              Silakan pilih tombol Ajukan Pengguguran Mata Kuliah di atas untuk membuat permohonan baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[650px]">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">No. Pengajuan</th>
                  <th className="px-4 py-3">Mata Kuliah</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Tanggal Diajukan</th>
                  <th className="px-4 py-3">Status Saat Ini</th>
                  <th className="px-4 py-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSubmissions.map((item) => {
                  const st = STATUS_MAP[item.status] || {
                    label: item.status,
                    badgeBg: 'bg-slate-50 text-slate-700',
                  }

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-3.5 font-bold text-[#002B49] whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItem(item)
                            setShowDetailModal(true)
                          }}
                          className="inline-flex items-center gap-1.5 hover:text-blue-700 transition"
                        >
                          <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>{item.nomorPengajuan}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-800">{item.kodeMatkul}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{item.namaMatkul}</div>
                        <span className="text-[10px] text-slate-400">{item.sks} SKS</span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Non-Inti</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">{formatWIBDate(item.createdAt)}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            item.status.includes('DITOLAK')
                              ? 'text-rose-700'
                              : item.status === 'DISETUJUI_AKADEMIK' || item.status === 'DISETUJUI_PRODI'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {item.status.includes('DITOLAK') ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : item.status === 'DISETUJUI_AKADEMIK' || item.status === 'DISETUJUI_PRODI' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{st.label}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItem(item)
                            setShowDetailModal(true)
                          }}
                          title="Lihat Detail Pengajuan"
                          className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#002B49] transition active:scale-95"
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
      </div>

      <StudentDetailModal
        open={showDetailModal}
        item={selectedItem}
        onClose={() => setShowDetailModal(false)}
        onUpdated={() => {
          invalidatePortalPengguguranCache()
          loadDashboard()
        }}
      />
    </div>
  )
}


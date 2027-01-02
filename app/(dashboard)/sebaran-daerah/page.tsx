'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MapPin,
  RefreshCw,
  Download,
  Users,
  UserCheck,
  Clock,
  CreditCard,
  Search,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  BarChart3,
  Table2,
} from 'lucide-react'
import { PageBanner } from '@/components/ui/page-banner'
import {
  Indonesia3DMap,
  type MapMetricKey,
  type UpbjjMapPoint,
} from '@/components/maps/indonesia-3d-map'
import { useDebounce } from '@/hooks/useDebounce'

const MASA_OPTIONS = [
  { value: '20261', label: '2026 Ganjil (20261)' },
  { value: '20252', label: '2025 Genap (20252)' },
  { value: '20251', label: '2025 Ganjil (20251)' },
]

export default function SebaranDaerahPage() {
  const [mounted, setMounted] = useState(false)
  const [masa, setMasa] = useState('20261')
  const [fakultas, setFakultas] = useState('ALL')
  const [prodi, setProdi] = useState('ALL')
  const [metric, setMetric] = useState<MapMetricKey>('totalCount')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 250)

  const [loading, setLoading] = useState(true)
  const [hasData, setHasData] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [totals, setTotals] = useState({
    aktifCount: 0,
    nonAktifCount: 0,
    belumRegCount: 0,
    belumBayarCount: 0,
    totalCount: 0,
  })
  const [upbjjList, setUpbjjList] = useState<UpbjjMapPoint[]>([])
  const [fakultasList, setFakultasList] = useState<Array<{ code: string; name: string }>>([])
  const [prodiList, setProdiList] = useState<Array<{ code: string; name: string; fakultasCode: string }>>([])
  const [selectedPoint, setSelectedPoint] = useState<UpbjjMapPoint | null>(null)
  const [prodiViewMode, setProdiViewMode] = useState<'chart' | 'table'>('chart')
  const [prodiSearch, setProdiSearch] = useState('')
  const [prodiSort, setProdiSort] = useState<'totalCount' | 'aktifCount' | 'nonAktifCount' | 'belumBayarCount'>('totalCount')
  const [showAllProdi, setShowAllProdi] = useState(false)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)

  // Sync Modal
  const [syncModalOpen, setSyncModalOpen] = useState(false)
  const [syncPages, setSyncPages] = useState<number>(0)
  const [syncing, setSyncing] = useState(false)
  const [syncProgress, setSyncProgress] = useState<{ percentage: number; statusText: string } | null>(null)
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null)

  useEffect(() => {
    setMounted(true)
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => {
        if (d?.role === 'superadmin') setIsSuperAdmin(true)
      })
      .catch(() => {})
  }, [])

  // Cegah penutupan modal (Escape / reload tab) saat pembaruan data berlangsung
  useEffect(() => {
    if (!syncModalOpen || !syncing) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [syncModalOpen, syncing])

  const fetchSebaran = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams({ masa, fakultas, prodi, search: debouncedSearch })
      const res = await fetch(`/api/sebaran-daerah?${params.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (json.success && json.data) {
        setHasData(json.data.hasData)
        setLastSyncedAt(json.data.lastSyncedAt)
        setTotals(json.data.totals)
        setUpbjjList(json.data.upbjjList)
        setFakultasList(json.data.fakultasList || [])
        setProdiList(json.data.prodiList || [])
      }
    } catch (e) {
      console.error('Failed to load sebaran:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchSebaran()
  }, [masa, fakultas, prodi, debouncedSearch])

  const handleSync = async () => {
    setSyncing(true)
    setSyncResult(null)
    setSyncProgress({ percentage: 2, statusText: 'Menyiapkan pembaruan data...' })
    try {
      const res = await fetch('/api/sebaran-daerah/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masa, pages: syncPages }),
      })
      if (!res.ok || !res.body) throw new Error('Gagal terhubung ke layanan pembaruan data.')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const chunks = buffer.split('\n\n')
        buffer = chunks.pop() || ''
        for (const chunk of chunks) {
          if (!chunk.startsWith('data: ')) continue
          try {
            const payload = JSON.parse(chunk.slice(6))
            if (payload.type === 'progress') {
              setSyncProgress({ percentage: payload.percentage || 0, statusText: payload.statusText || '' })
            } else if (payload.type === 'complete') {
              setSyncProgress({ percentage: 100, statusText: 'Selesai!' })
              setSyncResult({ success: true, message: payload.message || 'Data berhasil diperbarui.' })
              void fetchSebaran()
            } else if (payload.type === 'error') {
              setSyncResult({ success: false, message: payload.error || 'Gagal memperbarui data.' })
            }
          } catch {}
        }
      }
    } catch (err: any) {
      setSyncResult({ success: false, message: err?.message || 'Gagal memperbarui data.' })
    } finally {
      setSyncing(false)
    }
  }

  const metricTabs: Array<{ key: MapMetricKey; label: string; count: number; color: string; icon: any }> = useMemo(
    () => [
      { key: 'totalCount', label: 'Total Mahasiswa', count: totals.totalCount, color: 'text-sky-700 bg-sky-50 border-sky-200', icon: Users },
      { key: 'aktifCount', label: 'Aktif', count: totals.aktifCount, color: 'text-emerald-700 bg-emerald-50 border-emerald-200', icon: UserCheck },
      { key: 'nonAktifCount', label: 'Non-Aktif', count: totals.nonAktifCount, color: 'text-amber-700 bg-amber-50 border-amber-200', icon: Clock },
      { key: 'belumBayarCount', label: 'Belum Bayar Registrasi', count: totals.belumBayarCount, color: 'text-rose-700 bg-rose-50 border-rose-200', icon: CreditCard },
    ],
    [totals]
  )

  return (
    <div className="space-y-6">
      <PageBanner
        title="Sebaran Mahasiswa & Tagihan UT Daerah"
        description="Pemetaan 3D status aktif, non-aktif, dan tagihan registrasi belum terbayar seluruh fakultas per UT Daerah di Indonesia."
      />

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={masa}
            onChange={(e) => setMasa(e.target.value)}
            className="px-3 py-2 text-xs font-bold text-[#002B49] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
          >
            {MASA_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>

          <select
            value={fakultas}
            onChange={(e) => {
              setFakultas(e.target.value)
              setProdi('ALL')
            }}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
          >
            <option value="ALL">Semua Fakultas UT</option>
            {fakultasList.map((f) => (
              <option key={f.code} value={f.code}>{f.code} — {f.name}</option>
            ))}
          </select>

          <select
            value={prodi}
            onChange={(e) => setProdi(e.target.value)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20 max-w-[260px]"
          >
            <option value="ALL">Semua Program Studi</option>
            {prodiList.map((p) => (
              <option key={p.code} value={p.code}>{p.name}</option>
            ))}
          </select>

          {lastSyncedAt && (
            <span className="text-xs text-slate-500">
              Pembaruan terakhir:{' '}
              <strong className="text-slate-700">
                {new Date(lastSyncedAt).toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setSyncResult(null)
                setSyncProgress(null)
                setSyncModalOpen(true)
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold shadow-sm transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>Perbarui Data Peta</span>
            </button>
          )}
          <a
            href={`/api/sebaran-daerah/export?masa=${encodeURIComponent(masa)}&fakultas=${encodeURIComponent(fakultas)}&prodi=${encodeURIComponent(prodi)}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Excel</span>
          </a>
        </div>
      </div>

      {/* Empty Notice */}
      {!loading && !hasData && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              Data sebaran UT Daerah untuk masa <strong>{masa}</strong> belum diisi. Klik{' '}
              <strong>Perbarui Data Peta</strong> untuk menarik rekap terbaru dari layanan data UT.
            </span>
          </div>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold shrink-0 transition"
            >
              Perbarui Sekarang
            </button>
          )}
        </div>
      )}

      {/* 4 Interactive Metric Switcher Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {metricTabs.map((tab) => {
          const Icon = tab.icon
          const active = metric === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMetric(tab.key)}
              className={`p-4 rounded-2xl bg-white border text-left transition ${
                active ? 'border-[#002B49] ring-2 ring-[#002B49]/15 shadow-sm' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {tab.label}
                </span>
                <span className={`w-8 h-8 rounded-xl border flex items-center justify-center ${tab.color}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1.5">
                {loading ? '...' : tab.count.toLocaleString('id-ID')}
              </p>
            </button>
          )
        })}
      </div>

      {/* 3D Parallax Geography Map of Indonesia */}
      <Indonesia3DMap
        points={upbjjList}
        metric={metric}
        selectedKode={selectedPoint?.kodeUpbjj || null}
        onSelectPoint={(pt) => setSelectedPoint(pt)}
      />

      {/* Selected UT Daerah Detail Drawer Card */}
      {selectedPoint && (() => {
        const filteredProdi = [...selectedPoint.prodiBreakdown]
          .filter((pb) => {
            if (!prodiSearch.trim()) return true
            const q = prodiSearch.toLowerCase()
            return (
              pb.prodiName.toLowerCase().includes(q) ||
              pb.prodiCode.toLowerCase().includes(q) ||
              (pb.fakultasCode || '').toLowerCase().includes(q)
            )
          })
          .sort((a, b) => (b[prodiSort] || 0) - (a[prodiSort] || 0))

        const maxChartVal = Math.max(
          1,
          ...filteredProdi.map((pb) => Math.max(pb.totalCount, pb.aktifCount + pb.nonAktifCount + pb.belumBayarCount))
        )
        const visibleProdi = showAllProdi ? filteredProdi : filteredProdi.slice(0, 10)

        return (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#002B49] text-amber-300 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    UT Daerah {selectedPoint.namaUpbjj} (Kode {selectedPoint.kodeUpbjj})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Wilayah {selectedPoint.region} ({selectedPoint.prodiBreakdown.length} Program Studi)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                  Aktif: {selectedPoint.aktifCount.toLocaleString('id-ID')}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-bold">
                  Non-Aktif: {selectedPoint.nonAktifCount.toLocaleString('id-ID')}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold">
                  Belum Bayar: {selectedPoint.belumBayarCount.toLocaleString('id-ID')}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPoint(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {selectedPoint.prodiBreakdown.length > 0 ? (
              <div className="space-y-4">
                {/* Filter & View Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={prodiSearch}
                        onChange={(e) => setProdiSearch(e.target.value)}
                        placeholder="Cari program studi..."
                        className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20 w-48"
                      />
                    </div>
                    <select
                      value={prodiSort}
                      onChange={(e) => setProdiSort(e.target.value as any)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
                    >
                      <option value="totalCount">Urutkan: Terbanyak</option>
                      <option value="aktifCount">Urutkan: Aktif</option>
                      <option value="nonAktifCount">Urutkan: Non-Aktif</option>
                      <option value="belumBayarCount">Urutkan: Belum Bayar</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-3">
                    {prodiViewMode === 'chart' && (
                      <div className="hidden md:flex items-center gap-3 text-[11px] text-slate-600 font-medium">
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />Aktif</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />Non-Aktif</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />Belum Bayar</span>
                      </div>
                    )}
                    <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setProdiViewMode('chart')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          prodiViewMode === 'chart' ? 'bg-white text-[#002B49] shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>Grafik</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProdiViewMode('table')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          prodiViewMode === 'table' ? 'bg-white text-[#002B49] shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        <Table2 className="w-3.5 h-3.5" />
                        <span>Tabel</span>
                      </button>
                    </div>
                  </div>
                </div>

                {prodiViewMode === 'chart' ? (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {visibleProdi.map((pb) => {
                      const denom = maxChartVal
                      const wAktif = (pb.aktifCount / denom) * 100
                      const wNonAktif = (pb.nonAktifCount / denom) * 100
                      const wBelumBayar = (pb.belumBayarCount / denom) * 100
                      const totalShown = pb.totalCount || pb.belumBayarCount

                      return (
                        <div key={`${pb.prodiCode}-${pb.fakultasCode || ''}`} className="group space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {pb.fakultasCode && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold shrink-0">
                                  {pb.fakultasCode}
                                </span>
                              )}
                              <span className="font-semibold text-slate-800 truncate" title={pb.prodiName}>
                                {pb.prodiName}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0 text-[11px] tabular-nums">
                              <span className="text-emerald-700 font-semibold">{pb.aktifCount.toLocaleString('id-ID')}</span>
                              <span className="text-amber-700 font-semibold">{pb.nonAktifCount.toLocaleString('id-ID')}</span>
                              <span className="text-rose-700 font-semibold">{pb.belumBayarCount.toLocaleString('id-ID')}</span>
                              <span className="text-slate-900 font-bold w-14 text-right">{totalShown.toLocaleString('id-ID')}</span>
                            </div>
                          </div>
                          <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                            {wAktif > 0 && (
                              <div
                                className="h-full bg-emerald-500 transition-all duration-300"
                                style={{ width: `${Math.max(wAktif, 0.6)}%` }}
                                title={`Aktif: ${pb.aktifCount.toLocaleString('id-ID')}`}
                              />
                            )}
                            {wNonAktif > 0 && (
                              <div
                                className="h-full bg-amber-400 transition-all duration-300"
                                style={{ width: `${Math.max(wNonAktif, 0.6)}%` }}
                                title={`Non-Aktif: ${pb.nonAktifCount.toLocaleString('id-ID')}`}
                              />
                            )}
                            {wBelumBayar > 0 && (
                              <div
                                className="h-full bg-rose-500 transition-all duration-300"
                                style={{ width: `${Math.max(wBelumBayar, 0.6)}%` }}
                                title={`Belum Bayar: ${pb.belumBayarCount.toLocaleString('id-ID')}`}
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[380px] border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 font-bold sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">Fakultas</th>
                          <th className="px-3 py-2">Program Studi</th>
                          <th className="px-3 py-2 text-right">Aktif</th>
                          <th className="px-3 py-2 text-right">Non-Aktif</th>
                          <th className="px-3 py-2 text-right">Belum Bayar</th>
                          <th className="px-3 py-2 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleProdi.map((pb) => (
                          <tr key={`${pb.prodiCode}-${pb.fakultasCode || ''}`} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-600">{pb.fakultasCode || '-'}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{pb.prodiName}</td>
                            <td className="px-3 py-2 text-right text-emerald-700 font-semibold">{pb.aktifCount.toLocaleString('id-ID')}</td>
                            <td className="px-3 py-2 text-right text-amber-700 font-semibold">{pb.nonAktifCount.toLocaleString('id-ID')}</td>
                            <td className="px-3 py-2 text-right text-rose-700 font-semibold">{pb.belumBayarCount.toLocaleString('id-ID')}</td>
                            <td className="px-3 py-2 text-right font-bold text-slate-900">{pb.totalCount.toLocaleString('id-ID')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {filteredProdi.length > 10 && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllProdi((v) => !v)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#002B49] bg-slate-100 hover:bg-slate-200 transition"
                    >
                      {showAllProdi
                        ? 'Tampilkan 10 Teratas'
                        : `Tampilkan Semua (${filteredProdi.length} Program Studi)`}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Belum ada rincian per program studi untuk UT Daerah ini.</p>
            )}
          </div>
        )
      })()}

      {/* Table per UT Daerah */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Rekapitulasi per UT Daerah</h2>
            <p className="text-xs text-slate-500">Klik baris untuk menyorot lokasi di peta 3D</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau kode UT Daerah..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[740px]">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">UT Daerah</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3 text-right">Aktif</th>
                <th className="px-4 py-3 text-right">Non-Aktif</th>
                <th className="px-4 py-3 text-right">Belum Reg.</th>
                <th className="px-4 py-3 text-right">Belum Bayar</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {upbjjList.map((u) => {
                const isSel = selectedPoint?.kodeUpbjj === u.kodeUpbjj
                return (
                  <tr
                    key={u.kodeUpbjj}
                    onClick={() => setSelectedPoint(u)}
                    className={`cursor-pointer transition ${
                      isSel ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <span className="font-mono text-[11px] text-slate-400 mr-2">{u.kodeUpbjj}</span>
                      {u.namaUpbjj}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.region}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {u.aktifCount.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-700">
                      {u.nonAktifCount.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {u.belumRegCount.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-rose-700">
                      {u.belumBayarCount.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {u.totalCount.toLocaleString('id-ID')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sync Modal */}
      {mounted && syncModalOpen && createPortal(
        <div
          className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Perbarui Data Sebaran UT Daerah</h3>
              {!syncing && (
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {syncing && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium">
                Pembaruan data sedang berlangsung. Mohon tunggu hingga proses selesai sebelum menutup tampilan ini.
              </div>
            )}

            <div className="space-y-2 text-xs">
              <label className="font-semibold text-slate-700 block">Cakupan Pengambilan Data:</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Semua Data UT', pages: 0 },
                  { label: 'Sampel 50 rb', pages: 10 },
                  { label: 'Parsial 500 rb', pages: 100 },
                ].map((opt) => (
                  <button
                    key={opt.pages}
                    type="button"
                    disabled={syncing}
                    onClick={() => setSyncPages(opt.pages)}
                    className={`py-2 px-2.5 rounded-xl font-semibold border transition ${
                      syncPages === opt.pages
                        ? 'bg-[#002B49] text-white border-[#002B49]'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {syncProgress && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-700">
                  <span>{syncProgress.statusText}</span>
                  <span>{syncProgress.percentage}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#002B49] transition-all duration-300"
                    style={{ width: `${syncProgress.percentage}%` }}
                  />
                </div>
              </div>
            )}

            {syncResult && (
              <div
                className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
                  syncResult.success
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {syncResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span>{syncResult.message}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={syncing}
                onClick={() => setSyncModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={handleSync}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold disabled:opacity-60"
              >
                {syncing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{syncing ? 'Memperbarui...' : 'Mulai Pembaruan'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}


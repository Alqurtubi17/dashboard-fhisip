'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MapPin,
  Download,
  Users,
  UserCheck,
  Clock,
  CreditCard,
  Search,
  X,
  Globe2,
  Sun,
  Moon,
} from 'lucide-react'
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

export default function StandalonePetaSebaranPage() {
  const [mounted, setMounted] = useState(false)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [masa, setMasa] = useState('20261')
  const [fakultas, setFakultas] = useState('ALL')
  const [prodi, setProdi] = useState('ALL')
  const [metric, setMetric] = useState<MapMetricKey>('totalCount')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 250)

  const [loading, setLoading] = useState(true)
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
  const [prodiSearch, setProdiSearch] = useState('')
  const [prodiFakultasFilter, setProdiFakultasFilter] = useState('ALL')
  const [prodiSort, setProdiSort] = useState<'totalCount' | 'aktifCount' | 'nonAktifCount' | 'belumBayarCount'>('totalCount')

  useEffect(() => {
    setMounted(true)
    try {
      const saved = localStorage.getItem('peta-sebaran-theme')
      if (saved === 'light' || saved === 'dark') setTheme(saved)
    } catch {}
  }, [])

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem('peta-sebaran-theme', next)
      } catch {}
      return next
    })
  }

  const isLight = theme === 'light'

  // Kunci scroll halaman belakang saat modal terbuka
  useEffect(() => {
    if (!selectedPoint) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPoint(null)
    }
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleEsc)
    }
  }, [selectedPoint])

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        setLoading(true)
        const params = new URLSearchParams({ masa, fakultas, prodi, search: debouncedSearch })
        const res = await fetch(`/api/sebaran-daerah?${params.toString()}`, { cache: 'no-store' })
        const json = await res.json()
        if (active && json.success && json.data) {
          setLastSyncedAt(json.data.lastSyncedAt)
          setTotals(json.data.totals)
          setUpbjjList(json.data.upbjjList)
          setFakultasList(json.data.fakultasList || [])
          setProdiList(json.data.prodiList || [])
        }
      } catch (e) {
        console.error('Failed to load sebaran:', e)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [masa, fakultas, prodi, debouncedSearch])

  const metricTabs: Array<{ key: MapMetricKey; label: string; count: number; accent: string; icon: any }> = useMemo(
    () => [
      {
        key: 'totalCount',
        label: 'Total Mahasiswa',
        count: totals.totalCount,
        accent: isLight
          ? 'text-sky-700 bg-sky-50 border-sky-200'
          : 'text-sky-400 bg-sky-500/15 border-sky-400/30',
        icon: Users,
      },
      {
        key: 'aktifCount',
        label: 'Aktif',
        count: totals.aktifCount,
        accent: isLight
          ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
          : 'text-emerald-400 bg-emerald-500/15 border-emerald-400/30',
        icon: UserCheck,
      },
      {
        key: 'nonAktifCount',
        label: 'Non-Aktif',
        count: totals.nonAktifCount,
        accent: isLight
          ? 'text-amber-700 bg-amber-50 border-amber-200'
          : 'text-amber-400 bg-amber-500/15 border-amber-400/30',
        icon: Clock,
      },
      {
        key: 'belumBayarCount',
        label: 'Belum Bayar Registrasi',
        count: totals.belumBayarCount,
        accent: isLight
          ? 'text-rose-700 bg-rose-50 border-rose-200'
          : 'text-rose-400 bg-rose-500/15 border-rose-400/30',
        icon: CreditCard,
      },
    ],
    [totals, isLight]
  )

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isLight ? 'bg-slate-50 text-slate-900' : 'bg-[#020b18] text-slate-100'
      }`}
    >
      {/* Standalone Top Navbar */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md transition-colors duration-300 ${
          isLight
            ? 'border-slate-200/90 bg-white/90'
            : 'border-white/10 bg-[#04142b]/85'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-[#02142b] flex items-center justify-center shadow-lg shadow-amber-500/20">
              <Globe2 className="w-5 h-5" />
            </div>
            <div>
              <h1
                className={`text-sm sm:text-base font-extrabold tracking-tight ${
                  isLight ? 'text-[#002B49]' : 'text-white'
                }`}
              >
                Peta Sebaran Mahasiswa UT Daerah
              </h1>
              <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Pemetaan Nasional Status Aktif, Non-Aktif & Tagihan Registrasi
                {lastSyncedAt && (
                  <span>
                    {' '}(Diperbarui{' '}
                    {new Date(lastSyncedAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                    )
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={masa}
              onChange={(e) => setMasa(e.target.value)}
              className={`px-3 py-2 text-xs font-bold rounded-xl border focus:outline-none transition-colors ${
                isLight
                  ? 'text-[#002B49] bg-slate-50 border-slate-200 focus:ring-2 focus:ring-[#002B49]/20'
                  : 'text-white bg-white/10 border-white/15 focus:ring-2 focus:ring-amber-400/40'
              }`}
            >
              {MASA_OPTIONS.map((m) => (
                <option
                  key={m.value}
                  value={m.value}
                  className={isLight ? 'bg-white text-slate-900' : 'bg-[#04142b] text-white'}
                >
                  {m.label}
                </option>
              ))}
            </select>

            <select
              value={fakultas}
              onChange={(e) => {
                setFakultas(e.target.value)
                setProdi('ALL')
              }}
              className={`px-3 py-2 text-xs font-semibold rounded-xl border focus:outline-none transition-colors ${
                isLight
                  ? 'text-slate-700 bg-slate-50 border-slate-200 focus:ring-2 focus:ring-[#002B49]/20'
                  : 'text-slate-200 bg-white/10 border-white/15 focus:ring-2 focus:ring-amber-400/40'
              }`}
            >
              <option value="ALL" className={isLight ? 'bg-white text-slate-900' : 'bg-[#04142b] text-white'}>
                Semua Fakultas UT
              </option>
              {fakultasList.map((f) => (
                <option
                  key={f.code}
                  value={f.code}
                  className={isLight ? 'bg-white text-slate-900' : 'bg-[#04142b] text-white'}
                >
                  {f.code} — {f.name}
                </option>
              ))}
            </select>

            <select
              value={prodi}
              onChange={(e) => setProdi(e.target.value)}
              className={`px-3 py-2 text-xs font-semibold rounded-xl border focus:outline-none max-w-[220px] transition-colors ${
                isLight
                  ? 'text-slate-700 bg-slate-50 border-slate-200 focus:ring-2 focus:ring-[#002B49]/20'
                  : 'text-slate-200 bg-white/10 border-white/15 focus:ring-2 focus:ring-amber-400/40'
              }`}
            >
              <option value="ALL" className={isLight ? 'bg-white text-slate-900' : 'bg-[#04142b] text-white'}>
                Semua Program Studi
              </option>
              {prodiList.map((p) => (
                <option
                  key={p.code}
                  value={p.code}
                  className={isLight ? 'bg-white text-slate-900' : 'bg-[#04142b] text-white'}
                >
                  {p.name}
                </option>
              ))}
            </select>

            <a
              href={`/api/sebaran-daerah/export?masa=${encodeURIComponent(masa)}&fakultas=${encodeURIComponent(fakultas)}&prodi=${encodeURIComponent(prodi)}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Excel</span>
            </a>

            {/* Animated Pill Theme Switch (Sun / Moon) */}
            <button
              type="button"
              role="switch"
              aria-checked={!isLight}
              aria-label={isLight ? 'Aktifkan mode gelap' : 'Aktifkan mode terang'}
              onClick={toggleTheme}
              className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer items-center rounded-full border p-1 transition-colors duration-300 focus:outline-none ${
                isLight
                  ? 'bg-amber-100/90 border-amber-300/80'
                  : 'bg-slate-800 border-white/15'
              }`}
            >
              {/* Background static icons */}
              <Sun
                className={`w-3.5 h-3.5 ml-1 transition-opacity duration-300 ${
                  isLight ? 'opacity-0' : 'opacity-45 text-amber-300'
                }`}
              />
              <Moon
                className={`w-3.5 h-3.5 ml-auto mr-1 transition-opacity duration-300 ${
                  isLight ? 'opacity-45 text-slate-500' : 'opacity-0'
                }`}
              />

              {/* Sliding Circle Knob */}
              <span
                className={`pointer-events-none absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-full shadow-md transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                  isLight
                    ? 'translate-x-0 bg-white text-amber-500 rotate-0'
                    : 'translate-x-8 bg-[#002B49] text-amber-300 rotate-[360deg]'
                }`}
              >
                {isLight ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* 4 Metric Switcher Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {metricTabs.map((tab) => {
            const Icon = tab.icon
            const active = metric === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMetric(tab.key)}
                className={`p-4 rounded-2xl border text-left transition-all duration-200 ${
                  isLight
                    ? active
                      ? 'bg-white border-[#002B49] ring-2 ring-[#002B49]/15 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                    : active
                      ? 'bg-white/12 border-amber-400/60 ring-2 ring-amber-400/20 shadow-lg backdrop-blur-md'
                      : 'bg-white/5 border-white/10 hover:bg-white/8 backdrop-blur-md'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </span>
                  <span className={`w-8 h-8 rounded-xl border flex items-center justify-center ${tab.accent}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                </div>
                <p
                  className={`text-xl sm:text-2xl font-extrabold mt-1.5 tabular-nums ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {loading ? '...' : tab.count.toLocaleString('id-ID')}
                </p>
              </button>
            )
          })}
        </div>

        {/* 3D Parallax Map */}
        <Indonesia3DMap
          points={upbjjList}
          metric={metric}
          selectedKode={selectedPoint?.kodeUpbjj || null}
          onSelectPoint={(pt) => {
            setProdiFakultasFilter('ALL')
            setProdiSearch('')
            setSelectedPoint(pt)
          }}
        />

        {/* Rekapitulasi per UT Daerah */}
        <div
          className={`rounded-2xl border overflow-hidden transition-colors duration-300 ${
            isLight
              ? 'border-slate-200/90 bg-white shadow-2xs'
              : 'border-white/10 bg-white/5 backdrop-blur-md'
          }`}
        >
          <div
            className={`p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isLight ? 'border-slate-100' : 'border-white/10'
            }`}
          >
            <div>
              <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Rekapitulasi per UT Daerah
              </h2>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Klik baris untuk melihat rincian program studi
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama UT Daerah..."
                className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl border focus:outline-none transition-colors ${
                  isLight
                    ? 'text-slate-900 placeholder-slate-400 bg-slate-50 border-slate-200 focus:ring-2 focus:ring-[#002B49]/20'
                    : 'text-white placeholder-slate-400 bg-white/10 border-white/15 focus:ring-2 focus:ring-amber-400/30'
                }`}
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[740px]">
              <thead
                className={`font-bold uppercase tracking-wider border-b ${
                  isLight
                    ? 'bg-slate-50 text-slate-600 border-slate-200'
                    : 'bg-white/5 text-slate-300 border-white/10'
                }`}
              >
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
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-white/10'}`}>
                {upbjjList.map((u) => {
                  const isSel = selectedPoint?.kodeUpbjj === u.kodeUpbjj
                  return (
                    <tr
                      key={u.kodeUpbjj}
                      onClick={() => {
                        setProdiFakultasFilter('ALL')
                        setProdiSearch('')
                        setSelectedPoint(u)
                      }}
                      className={`cursor-pointer transition ${
                        isLight
                          ? isSel
                            ? 'bg-amber-50/70'
                            : 'hover:bg-slate-50'
                          : isSel
                            ? 'bg-amber-400/15'
                            : 'hover:bg-white/5'
                      }`}
                    >
                      <td className={`px-4 py-3 font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {u.namaUpbjj}
                      </td>
                      <td className={`px-4 py-3 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {u.region}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums ${
                          isLight ? 'text-emerald-700' : 'text-emerald-400'
                        }`}
                      >
                        {u.aktifCount.toLocaleString('id-ID')}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums ${
                          isLight ? 'text-amber-700' : 'text-amber-400'
                        }`}
                      >
                        {u.nonAktifCount.toLocaleString('id-ID')}
                      </td>
                      <td
                        className={`px-4 py-3 text-right tabular-nums ${
                          isLight ? 'text-slate-600' : 'text-slate-300'
                        }`}
                      >
                        {u.belumRegCount.toLocaleString('id-ID')}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          isLight ? 'text-rose-700' : 'text-rose-400'
                        }`}
                      >
                        {u.belumBayarCount.toLocaleString('id-ID')}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          isLight ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {u.totalCount.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Pop-Up Modal Detail UT Daerah */}
      {mounted && selectedPoint && createPortal(
        (() => {
          const availableFaks = Array.from(
            new Set(selectedPoint.prodiBreakdown.map((pb) => pb.fakultasCode || 'UT'))
          )
          const filteredProdi = [...selectedPoint.prodiBreakdown]
            .filter((pb) => {
              if (prodiFakultasFilter !== 'ALL' && (pb.fakultasCode || 'UT') !== prodiFakultasFilter) {
                return false
              }
              if (!prodiSearch.trim()) return true
              const q = prodiSearch.toLowerCase()
              return (
                pb.prodiName.toLowerCase().includes(q) ||
                pb.prodiCode.toLowerCase().includes(q)
              )
            })
            .sort((a, b) => (b[prodiSort] || 0) - (a[prodiSort] || 0))

          const top5Prodi = filteredProdi.slice(0, 5)
          const restProdi = filteredProdi.slice(5)
          const maxBarVal = Math.max(
            1,
            ...top5Prodi.map((pb) => Math.max(pb.totalCount, pb.aktifCount + pb.nonAktifCount + pb.belumBayarCount))
          )

          return (
            <div
              className="fixed inset-0 z-[115] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-[fadeIn_0.18s_ease-out]"
              onClick={() => setSelectedPoint(null)}
            >
              <style>{`
                @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
                @keyframes popIn { from { opacity: 0; transform: scale(0.94) translateY(8px); } to { opacity: 1; transform: scale(1) translateY(0); } }
              `}</style>
              <div
                className="bg-white text-slate-900 w-full max-w-4xl max-h-[88vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-[popIn_0.22s_cubic-bezier(0.16,1,0.3,1)]"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#002B49] text-amber-300 flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        UT Daerah {selectedPoint.namaUpbjj}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Rincian Sebaran Mahasiswa per Program Studi
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/api/sebaran-daerah/export?masa=${encodeURIComponent(masa)}&fakultas=${encodeURIComponent(prodiFakultasFilter)}&prodi=${encodeURIComponent(prodi)}&upbjj=${encodeURIComponent(selectedPoint.kodeUpbjj)}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Excel</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setSelectedPoint(null)}
                      className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Summary Strip */}
                <div className="px-6 py-3 bg-slate-50/80 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-slate-400">Total</span>
                    <span className="text-sm font-extrabold text-slate-900">{selectedPoint.totalCount.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200/80 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-emerald-600">Aktif</span>
                    <span className="text-sm font-extrabold text-emerald-700">{selectedPoint.aktifCount.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-amber-200/80 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-amber-600">Non-Aktif</span>
                    <span className="text-sm font-extrabold text-amber-700">{selectedPoint.nonAktifCount.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-rose-200/80 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-rose-600">Belum Bayar</span>
                    <span className="text-sm font-extrabold text-rose-700">{selectedPoint.belumBayarCount.toLocaleString('id-ID')}</span>
                  </div>
                </div>

                {/* Controls */}
                <div className="px-6 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <div className="relative min-w-[200px] flex-1 max-w-xs">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={prodiSearch}
                        onChange={(e) => setProdiSearch(e.target.value)}
                        placeholder="Cari program studi..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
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

                  {availableFaks.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setProdiFakultasFilter('ALL')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                          prodiFakultasFilter === 'ALL'
                            ? 'bg-[#002B49] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Semua Fakultas
                      </button>
                      {availableFaks.map((fk) => (
                        <button
                          key={fk}
                          type="button"
                          onClick={() => setProdiFakultasFilter(fk)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                            prodiFakultasFilter === fk
                              ? 'bg-[#002B49] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {fk}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Scrollable Body: Top 5 Grafik + Sisanya di Tabel */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  {filteredProdi.length > 0 ? (
                    <>
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Grafik 5 Program Studi Teratas
                          </h4>
                          <div className="flex items-center gap-4 text-[11px] text-slate-500 font-medium">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />Aktif</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-amber-400" />Non-Aktif</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />Belum Bayar</span>
                          </div>
                        </div>

                        <div className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-3">
                          {top5Prodi.map((pb, idx) => {
                            const wAktif = (pb.aktifCount / maxBarVal) * 100
                            const wNonAktif = (pb.nonAktifCount / maxBarVal) * 100
                            const wBelumBayar = (pb.belumBayarCount / maxBarVal) * 100
                            const totalShown = pb.totalCount || pb.belumBayarCount

                            return (
                              <div key={`${pb.prodiCode}-${pb.fakultasCode || ''}`} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-5 h-5 rounded-md bg-[#002B49]/10 text-[#002B49] text-[10px] font-bold flex items-center justify-center shrink-0">
                                      {idx + 1}
                                    </span>
                                    {pb.fakultasCode && (
                                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-semibold text-[10px] shrink-0">
                                        {pb.fakultasCode}
                                      </span>
                                    )}
                                    <span className="font-semibold text-slate-800 truncate" title={pb.prodiName}>
                                      {pb.prodiName}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0 text-[11px] tabular-nums">
                                    <span className="text-emerald-700 font-semibold">{pb.aktifCount.toLocaleString('id-ID')}</span>
                                    <span className="text-amber-700 font-semibold">{pb.nonAktifCount.toLocaleString('id-ID')}</span>
                                    <span className="text-rose-700 font-semibold">{pb.belumBayarCount.toLocaleString('id-ID')}</span>
                                    <span className="text-slate-900 font-bold w-14 text-right">{totalShown.toLocaleString('id-ID')}</span>
                                  </div>
                                </div>
                                <div className="h-3 w-full rounded-full bg-white border border-slate-200/70 overflow-hidden flex">
                                  {wAktif > 0 && (
                                    <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${Math.max(wAktif, 0.5)}%` }} />
                                  )}
                                  {wNonAktif > 0 && (
                                    <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${Math.max(wNonAktif, 0.5)}%` }} />
                                  )}
                                  {wBelumBayar > 0 && (
                                    <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${Math.max(wBelumBayar, 0.5)}%` }} />
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      {restProdi.length > 0 && (
                        <div className="space-y-2.5">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Program Studi Lainnya
                          </h4>
                          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                            <table className="w-full text-xs text-left">
                              <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                  <th className="px-3.5 py-2.5 w-10 text-center">No</th>
                                  <th className="px-3.5 py-2.5">Fakultas</th>
                                  <th className="px-3.5 py-2.5">Program Studi</th>
                                  <th className="px-3.5 py-2.5 text-right">Aktif</th>
                                  <th className="px-3.5 py-2.5 text-right">Non-Aktif</th>
                                  <th className="px-3.5 py-2.5 text-right">Belum Bayar</th>
                                  <th className="px-3.5 py-2.5 text-right">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {restProdi.map((pb, idx) => (
                                  <tr key={`${pb.prodiCode}-${pb.fakultasCode || ''}`} className="hover:bg-slate-50/80">
                                    <td className="px-3.5 py-2.5 text-center text-slate-400 font-semibold">{idx + 6}</td>
                                    <td className="px-3.5 py-2.5 font-semibold text-slate-600">{pb.fakultasCode || '-'}</td>
                                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">{pb.prodiName}</td>
                                    <td className="px-3.5 py-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                                      {pb.aktifCount.toLocaleString('id-ID')}
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-semibold text-amber-700 tabular-nums">
                                      {pb.nonAktifCount.toLocaleString('id-ID')}
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                                      {pb.belumBayarCount.toLocaleString('id-ID')}
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                                      {(pb.totalCount || pb.belumBayarCount).toLocaleString('id-ID')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-slate-500 text-center py-8">Tidak ada program studi yang sesuai.</p>
                  )}
                </div>
              </div>
            </div>
          )
        })(),
        document.body
      )}
    </div>
  )
}

'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Moon, Search, Sun, X } from 'lucide-react'
import {
  Indonesia3DMap,
  type MapMetricKey,
  type UpbjjMapPoint,
} from '@/components/maps/indonesia-3d-map'
import type { UtRegion } from '@/lib/ut-daerah-geo'

function formatIdInt(n: number): string {
  return Math.round(n).toLocaleString('id-ID')
}

function formatIdPct(part: number, total: number): string {
  if (!total || total <= 0) return '0,0%'
  return `${((part / total) * 100).toFixed(1).replace('.', ',')}%`
}

function formatUtUnitName(nama: string): string {
  const clean = String(nama || '').trim()
  if (!clean) return 'UT'
  if (clean.toLowerCase().includes('luar negeri')) return clean
  if (clean.toLowerCase().startsWith('ut ')) return clean
  return `UT ${clean}`
}

/** Menghitung angka berjalan halus selama ~1,5 detik */
function useAnimatedNumber(target: number, duration = 1450): number {
  const [display, setDisplay] = useState(0)
  const currentRef = useRef(0)

  useEffect(() => {
    const startVal = currentRef.current
    const diff = target - startVal
    if (diff === 0) return
    const startTime = performance.now()
    let raf = 0

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration)
      const ease = 1 - Math.pow(1 - t, 3)
      const val = startVal + diff * ease
      currentRef.current = val
      setDisplay(val)
      if (t < 1) {
        raf = requestAnimationFrame(step)
      } else {
        currentRef.current = target
        setDisplay(target)
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])

  return display
}

const METRIC_OPTIONS: Array<{ key: MapMetricKey; label: string }> = [
  { key: 'totalCount', label: 'Total' },
  { key: 'aktifCount', label: 'Aktif' },
  { key: 'nonAktifCount', label: 'Non-Aktif' },
  { key: 'belumRegCount', label: 'Belum Registrasi' },
  { key: 'belumBayarCount', label: 'Belum Bayar' },
]

export default function StandalonePetaSebaranPage() {
  const [masa] = useState('20261')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const isLight = theme === 'light'
  const [metric, setMetric] = useState<MapMetricKey>('totalCount')
  const [groupMode, setGroupMode] = useState<'daerah' | 'wilayah'>('daerah')
  const [search, setSearch] = useState('')
  const [cardOpen, setCardOpen] = useState(true)
  const [selectedRegion, setSelectedRegion] = useState<Exclude<UtRegion, 'Luar Negeri'> | null>(null)
  const [selectedPoint, setSelectedPoint] = useState<UpbjjMapPoint | null>(null)

  const [upbjjList, setUpbjjList] = useState<UpbjjMapPoint[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        setLoading(true)
        const res = await fetch(`/api/sebaran-daerah?masa=${encodeURIComponent(masa)}`, {
          cache: 'no-store',
        })
        const json = await res.json()
        if (active && json.success && json.data) {
          setUpbjjList(json.data.upbjjList || [])
        }
      } catch (e) {
        console.error('Gagal memuat data sebaran:', e)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [masa])

  // Data sesuai wilayah terpilih (atau seluruh UT Daerah + layanan luar negeri)
  const scopedPoints = useMemo(() => {
    if (!selectedRegion) return upbjjList
    return upbjjList.filter((u) => u.region === selectedRegion)
  }, [upbjjList, selectedRegion])

  const summary = useMemo(() => {
    const agg = scopedPoints.reduce(
      (acc, u) => {
        acc.aktifCount += u.aktifCount
        acc.nonAktifCount += u.nonAktifCount
        acc.belumRegCount += u.belumRegCount
        acc.belumBayarCount += u.belumBayarCount
        acc.totalCount += u.totalCount
        return acc
      },
      { aktifCount: 0, nonAktifCount: 0, belumRegCount: 0, belumBayarCount: 0, totalCount: 0 }
    )
    const sumFour = agg.aktifCount + agg.nonAktifCount + agg.belumRegCount + agg.belumBayarCount
    const otherCount = Math.max(0, agg.totalCount - sumFour)
    return { ...agg, otherCount }
  }, [scopedPoints])

  const animTotal = useAnimatedNumber(summary.totalCount)
  const animAktif = useAnimatedNumber(summary.aktifCount)
  const animNonAktif = useAnimatedNumber(summary.nonAktifCount)
  const animBelumReg = useAnimatedNumber(summary.belumRegCount)
  const animBelumBayar = useAnimatedNumber(summary.belumBayarCount)
  const animOther = useAnimatedNumber(summary.otherCount)

  // Sorotan utama dihitung langsung dari data
  const highlights = useMemo(() => {
    if (upbjjList.length === 0) return []
    const byRegion = new Map<string, number>()
    for (const u of upbjjList) {
      byRegion.set(u.region, (byRegion.get(u.region) || 0) + u.totalCount)
    }
    const topRegion = Array.from(byRegion.entries()).sort((a, b) => b[1] - a[1])[0]
    const allTotal = upbjjList.reduce((s, u) => s + u.totalCount, 0)
    const topDaerah = [...scopedPoints]
      .filter((u) => u.kodeUpbjj !== '90')
      .sort((a, b) => b.totalCount - a.totalCount)[0]
    const highestActive = [...scopedPoints]
      .filter((u) => u.totalCount >= 500 && u.kodeUpbjj !== '90')
      .sort((a, b) => b.aktifCount / b.totalCount - a.aktifCount / a.totalCount)[0]

    const items: string[] = []
    if (!selectedRegion && topRegion && allTotal > 0) {
      items.push(
        `Konsentrasi terbesar berada di wilayah ${topRegion[0]} dengan ${formatIdPct(topRegion[1], allTotal)} dari total mahasiswa.`
      )
    }
    if (topDaerah) {
      items.push(
        `${topDaerah.namaUpbjj} menjadi UT Daerah terbesar dengan ${formatIdInt(topDaerah.totalCount)} mahasiswa.`
      )
    }
    if (highestActive) {
      items.push(
        `Persentase mahasiswa aktif tertinggi tercatat di ${formatUtUnitName(highestActive.namaUpbjj)} sebesar ${formatIdPct(highestActive.aktifCount, highestActive.totalCount)}.`
      )
    }
    return items
  }, [upbjjList, scopedPoints, selectedRegion])

  // Daftar peringkat UT Daerah atau Wilayah
  const rankedDaerah = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...scopedPoints]
      .filter((u) => (q ? u.namaUpbjj.toLowerCase().includes(q) || u.region.toLowerCase().includes(q) : true))
      .sort((a, b) => (b[metric] || 0) - (a[metric] || 0))
  }, [scopedPoints, search, metric])

  const rankedWilayah = useMemo(() => {
    const map = new Map<
      string,
      { region: string; aktifCount: number; nonAktifCount: number; belumRegCount: number; belumBayarCount: number; totalCount: number }
    >()
    for (const u of scopedPoints) {
      const cur = map.get(u.region) || {
        region: u.region,
        aktifCount: 0,
        nonAktifCount: 0,
        belumRegCount: 0,
        belumBayarCount: 0,
        totalCount: 0,
      }
      cur.aktifCount += u.aktifCount
      cur.nonAktifCount += u.nonAktifCount
      cur.belumRegCount += u.belumRegCount
      cur.belumBayarCount += u.belumBayarCount
      cur.totalCount += u.totalCount
      map.set(u.region, cur)
    }
    const q = search.trim().toLowerCase()
    return Array.from(map.values())
      .filter((w) => (q ? w.region.toLowerCase().includes(q) : true))
      .sort((a, b) => (b[metric] || 0) - (a[metric] || 0))
  }, [scopedPoints, search, metric])

  const maxListVal = useMemo(() => {
    if (groupMode === 'daerah') {
      return Math.max(1, ...rankedDaerah.map((d) => d[metric] || 0))
    }
    return Math.max(1, ...rankedWilayah.map((w) => w[metric] || 0))
  }, [groupMode, rankedDaerah, rankedWilayah, metric])

  const handleSelectPoint = (pt: UpbjjMapPoint) => {
    setSelectedPoint(pt)
    if (pt.region !== 'Luar Negeri') {
      setSelectedRegion(pt.region as Exclude<UtRegion, 'Luar Negeri'>)
    }
    setCardOpen(true)
  }

  const handleSelectRegion = (reg: Exclude<UtRegion, 'Luar Negeri'> | null) => {
    setSelectedRegion(reg)
    setSelectedPoint(null)
  }

  const activeMetricIndex = Math.max(
    0,
    METRIC_OPTIONS.findIndex((m) => m.key === metric)
  )

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden transition-colors duration-500 ${
        isLight ? 'bg-[#dde8f4] text-[#0f2137]' : 'bg-[#07111e] text-[#f4efe4]'
      }`}
    >
      {/* Kepala Halaman Resmi: hanya satu judul persis */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-5 sm:px-7 pt-5 pb-3">
        <h1
          className={`text-lg sm:text-2xl font-semibold tracking-tight transition-colors duration-300 ${
            isLight ? 'text-[#0f2137]' : 'text-[#f7f2e7]'
          }`}
        >
          Sebaran Mahasiswa Universitas Terbuka
        </h1>
      </header>

      {/* Tombol Geser Mode Gelap / Mode Terang */}
      <button
        type="button"
        role="switch"
        aria-checked={isLight}
        aria-label={isLight ? 'Ubah ke mode gelap' : 'Ubah ke mode terang'}
        onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        style={{
          backgroundColor: isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(11, 25, 44, 0.92)',
        }}
        className={`fixed top-4 right-4 sm:top-5 sm:right-5 z-40 w-16 h-8 rounded-full p-1 border flex items-center justify-between shadow-lg backdrop-blur-md transition-colors duration-300 active:scale-95 ${
          isLight ? 'border-slate-300/90' : 'border-[#d8be7d]/35'
        }`}
      >
        <span
          className={`absolute top-1 left-1 w-6 h-6 rounded-full shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isLight ? 'translate-x-8 bg-[#1e3a5f]' : 'translate-x-0 bg-[#d8be7d]'
          }`}
        />
        <span className="relative z-10 w-6 h-6 flex items-center justify-center">
          <Moon className={`w-3.5 h-3.5 transition-colors ${isLight ? 'text-slate-500' : 'text-[#0b1829]'}`} />
        </span>
        <span className="relative z-10 w-6 h-6 flex items-center justify-center">
          <Sun className={`w-3.5 h-3.5 transition-colors ${isLight ? 'text-[#f8fafc]' : 'text-slate-300'}`} />
        </span>
      </button>

      {/* Peta 3D Seluruh Layar */}
      <div className="absolute inset-0">
        <Indonesia3DMap
          points={upbjjList}
          metric={metric}
          selectedKode={selectedPoint?.kodeUpbjj || null}
          selectedRegion={selectedRegion}
          cardOpen={cardOpen}
          fullViewport
          theme={theme}
          onSelectPoint={handleSelectPoint}
          onSelectRegion={handleSelectRegion}
        />
      </div>

      {/* Penanda kecil "Ringkasan" di tepi kanan saat kartu ditutup */}
      <button
        type="button"
        onClick={() => setCardOpen(true)}
        style={{
          backgroundColor: isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(11, 25, 44, 0.96)',
          writingMode: 'vertical-rl',
        }}
        className={`fixed z-30 right-0 top-1/2 -translate-y-1/2 px-3 py-3.5 rounded-l-xl border border-r-0 text-xs font-medium tracking-wide shadow-[0_8px_24px_rgba(0,0,0,0.25)] transition-all duration-300 ease-out active:scale-95 ${
          isLight
            ? 'border-slate-300 text-[#0f2137] hover:border-[#1e3a5f]/50'
            : 'border-[#d8be7d]/40 text-[#f4efe4] hover:border-[#d8be7d]/70'
        } ${
          cardOpen
            ? 'translate-x-full opacity-0 pointer-events-none'
            : 'translate-x-0 opacity-100'
        }`}
      >
        Ringkasan
      </button>

      {/* Kartu Ringkasan Melayang (Sisi kanan di komputer, lembar bawah di telepon genggam) */}
      <aside
        style={{
          backgroundColor: isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(8, 19, 34, 0.95)',
        }}
        className={`fixed z-30 backdrop-blur-xl border flex flex-col overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]
          bottom-0 left-0 right-0 max-h-[70vh] rounded-t-2xl
          md:top-16 md:bottom-4 md:left-auto md:right-4 md:w-[395px] md:max-h-none md:rounded-2xl
          ${
            isLight
              ? 'border-slate-300/90 shadow-[0_24px_60px_rgba(15,33,55,0.16)] text-[#0f2137]'
              : 'border-[#d8be7d]/20 shadow-[0_24px_60px_rgba(2,6,14,0.8)] text-[#f4efe4]'
          }
          ${
            cardOpen
              ? 'translate-y-0 md:translate-y-0 md:translate-x-0 opacity-100'
              : 'translate-y-full md:translate-y-0 md:translate-x-[110%] opacity-0 pointer-events-none'
          }
        `}
      >
        {/* Garis aksen emas tipis di bagian atas kartu */}
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background: isLight
              ? 'linear-gradient(90deg, rgba(30,58,95,0.08) 0%, rgba(180,139,62,0.7) 50%, rgba(30,58,95,0.08) 100%)'
              : 'linear-gradient(90deg, rgba(216,190,125,0.08) 0%, rgba(216,190,125,0.65) 50%, rgba(216,190,125,0.08) 100%)',
          }}
        />

        {/* Kepala Kartu dengan tanda silang tetap di pojok kanan atas */}
        <div
          className={`shrink-0 px-5 pt-4 pb-3.5 border-b flex items-start justify-between gap-3 ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
          style={{
            backgroundColor: isLight ? 'rgba(248, 250, 252, 0.98)' : 'rgba(9, 22, 39, 0.98)',
          }}
        >
          <div>
            <h2 className={`text-[17px] font-semibold tracking-tight ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
              {selectedPoint
                ? formatUtUnitName(selectedPoint.namaUpbjj)
                : selectedRegion
                  ? `Wilayah ${selectedRegion}`
                  : 'Seluruh UT Daerah'}
            </h2>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-300/90'}`}>
              {selectedPoint
                ? 'Rincian sebaran mahasiswa dan status registrasi'
                : selectedRegion
                  ? 'Cakupan seluruh unit pada wilayah terpilih'
                  : 'Mencakup seluruh UT Daerah dan layanan luar negeri'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup ringkasan"
            onClick={() => setCardOpen(false)}
            className={`shrink-0 p-1.5 rounded-lg border active:scale-95 transition ${
              isLight
                ? 'border-slate-300 bg-white text-slate-600 hover:text-[#0f2137] hover:bg-slate-100'
                : 'border-white/15 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 hover:border-[#d8be7d]/40'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Isi Kartu dapat digulir dengan scrollbar yang rapi */}
        <div
          className={`flex-1 overflow-y-auto px-5 py-4 space-y-4 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full ${
            isLight
              ? '[&::-webkit-scrollbar-thumb]:bg-slate-300 hover:[&::-webkit-scrollbar-thumb]:bg-slate-400'
              : '[&::-webkit-scrollbar-thumb]:bg-white/15 hover:[&::-webkit-scrollbar-thumb]:bg-[#d8be7d]/40'
          }`}
        >
          {selectedPoint ? (
            /* Rincian UT terpilih */
            <div className="space-y-4 animate-[fadeSlide_0.35s_ease-out]">
              <button
                type="button"
                onClick={() => setSelectedPoint(null)}
                className={`inline-flex items-center gap-1.5 text-xs font-medium active:scale-95 transition ${
                  isLight ? 'text-[#1e40af] hover:text-[#1d4ed8]' : 'text-[#e5cfa0] hover:text-[#f5e6c4]'
                }`}
              >
                <span>←</span>
                <span>
                  Kembali ke ringkasan {selectedRegion ? `wilayah ${selectedRegion}` : 'seluruh UT Daerah'}
                </span>
              </button>

              <div
                className={`p-4 rounded-xl border shadow-inner ${
                  isLight ? 'border-slate-200/90' : 'border-[#d8be7d]/25'
                }`}
                style={{
                  background: isLight
                    ? 'linear-gradient(135deg, #eef4fb 0%, #e1ecf8 100%)'
                    : 'linear-gradient(135deg, rgba(24,49,80,0.75) 0%, rgba(12,26,45,0.92) 100%)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    Total Mahasiswa
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border tabular-nums ${
                      isLight
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#6ea388]/20 text-[#9ad0b3] border-[#6ea388]/35'
                    }`}
                  >
                    Aktif {formatIdPct(selectedPoint.aktifCount, selectedPoint.totalCount)}
                  </span>
                </div>
                <div className={`text-3xl font-bold tracking-tight mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                  {formatIdInt(selectedPoint.totalCount)}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className={`p-3 rounded-xl border border-t-2 border-t-[#6ea388] ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span>Aktif</span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-emerald-700' : 'text-[#89bfa1]'}`}>
                      {formatIdPct(selectedPoint.aktifCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(selectedPoint.aktifCount)}
                  </div>
                </div>
                <div className={`p-3 rounded-xl border border-t-2 border-t-[#d8be7d] ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span>Non-Aktif</span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-amber-700' : 'text-[#e2c987]'}`}>
                      {formatIdPct(selectedPoint.nonAktifCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(selectedPoint.nonAktifCount)}
                  </div>
                </div>
                <div className={`p-3 rounded-xl border border-t-2 border-t-slate-400 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span>Belum Registrasi</span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      {formatIdPct(selectedPoint.belumRegCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(selectedPoint.belumRegCount)}
                  </div>
                </div>
                <div className={`p-3 rounded-xl border border-t-2 border-t-[#c97a68] ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span>Belum Bayar</span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-rose-700' : 'text-[#df9686]'}`}>
                      {formatIdPct(selectedPoint.belumBayarCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(selectedPoint.belumBayarCount)}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${isLight ? 'text-[#0f2137]' : 'text-[#e7decb]'}`}>
                    Rincian Program Studi
                  </span>
                  <span className={`text-[10px] tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {selectedPoint.prodiBreakdown.length} program studi
                  </span>
                </div>
                <div
                  className={`space-y-2 max-h-64 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full ${
                    isLight ? '[&::-webkit-scrollbar-thumb]:bg-slate-300' : '[&::-webkit-scrollbar-thumb]:bg-white/15'
                  }`}
                >
                  {[...selectedPoint.prodiBreakdown]
                    .sort((a, b) => b.totalCount - a.totalCount)
                    .map((pb) => {
                      const pbTotal = pb.totalCount || pb.belumBayarCount
                      const pct = selectedPoint.totalCount > 0 ? Math.max(2, (pbTotal / selectedPoint.totalCount) * 100) : 0
                      return (
                        <div
                          key={`${pb.prodiCode}-${pb.fakultasCode || ''}`}
                          className={`p-3 rounded-xl border text-xs space-y-1.5 transition ${
                            isLight
                              ? 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                              : 'bg-white/[0.04] hover:bg-white/[0.07] border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-medium truncate ${isLight ? 'text-[#0f2137]' : 'text-[#f4efe4]'}`}>
                              {pb.prodiName}
                            </span>
                            <span className={`font-semibold tabular-nums shrink-0 ${isLight ? 'text-[#8a6518]' : 'text-[#f5e6c4]'}`}>
                              {formatIdInt(pbTotal)}
                            </span>
                          </div>
                          <div className={`text-[10px] flex items-center gap-2 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            <span>Aktif {formatIdInt(pb.aktifCount)}</span>
                            <span>·</span>
                            <span>Non-Aktif {formatIdInt(pb.nonAktifCount)}</span>
                          </div>
                          <div className={`h-1 w-full rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
                            <div
                              className={`h-full rounded-full ${isLight ? 'bg-[#3e6896]' : 'bg-[#d8be7d]/80'}`}
                              style={{ width: `${Math.min(100, pct * 2.2)}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>

              <div className={`pt-2 border-t ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                <a
                  href={`/api/sebaran-daerah/export?masa=${encodeURIComponent(masa)}&upbjj=${encodeURIComponent(selectedPoint.kodeUpbjj)}`}
                  className={`w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium active:scale-[0.99] transition shadow-sm ${
                    isLight
                      ? 'bg-[#1e3a5f] hover:bg-[#162d4a] border-[#1e3a5f] text-white'
                      : 'bg-[#152b47] hover:bg-[#1c385c] border-[#d8be7d]/35 text-[#f5e6c4]'
                  }`}
                >
                  <Download className={`w-3.5 h-3.5 ${isLight ? 'text-[#f5d78e]' : 'text-[#d8be7d]'}`} />
                  <span>Unduh Rincian {formatUtUnitName(selectedPoint.namaUpbjj)} (Excel)</span>
                </a>
              </div>
            </div>
          ) : (
            /* Ringkasan Keseluruhan / Wilayah */
            <div className="space-y-4">
              {/* Total Mahasiswa */}
              <div
                className={`p-4 rounded-xl border shadow-inner transition-all duration-500 ${
                  isLight ? 'border-slate-200/90' : 'border-[#d8be7d]/25'
                } ${cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
                style={{
                  transitionDelay: '60ms',
                  background: isLight
                    ? 'linear-gradient(135deg, #eef4fb 0%, #e1ecf8 100%)'
                    : 'linear-gradient(135deg, rgba(24,49,80,0.75) 0%, rgba(12,26,45,0.92) 100%)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    Total Mahasiswa
                  </span>
                  {!loading && summary.totalCount > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border tabular-nums ${
                        isLight
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-[#6ea388]/20 text-[#9ad0b3] border-[#6ea388]/35'
                      }`}
                    >
                      Aktif {formatIdPct(summary.aktifCount, summary.totalCount)}
                    </span>
                  )}
                </div>
                <div className={`text-3xl font-bold tracking-tight mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                  {loading ? '...' : formatIdInt(animTotal)}
                </div>
              </div>

              {/* 4 Kartu Status */}
              <div
                className={`grid grid-cols-2 gap-2.5 transition-all duration-500 ${
                  cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
                style={{ transitionDelay: '120ms' }}
              >
                <div className={`p-3 rounded-xl border border-t-2 border-t-[#6ea388] ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between gap-1 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#6ea388]" />
                      <span>Aktif</span>
                    </span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-emerald-700' : 'text-[#89bfa1]'}`}>
                      {formatIdPct(summary.aktifCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(animAktif)}
                  </div>
                </div>
                <div className={`p-3 rounded-xl border border-t-2 border-t-[#d8be7d] ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between gap-1 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#d8be7d]" />
                      <span>Non-Aktif</span>
                    </span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-amber-700' : 'text-[#e2c987]'}`}>
                      {formatIdPct(summary.nonAktifCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(animNonAktif)}
                  </div>
                </div>
                <div className={`p-3 rounded-xl border border-t-2 border-t-slate-400 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between gap-1 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                      <span>Belum Registrasi</span>
                    </span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      {formatIdPct(summary.belumRegCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(animBelumReg)}
                  </div>
                </div>
                <div className={`p-3 rounded-xl border border-t-2 border-t-[#c97a68] ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.04] border-white/10'}`}>
                  <div className={`flex items-center justify-between gap-1 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#c97a68]" />
                      <span>Belum Bayar</span>
                    </span>
                    <span className={`text-[10px] font-medium tabular-nums ${isLight ? 'text-rose-700' : 'text-[#df9686]'}`}>
                      {formatIdPct(summary.belumBayarCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className={`text-base font-semibold mt-1 tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-[#faf5ea]'}`}>
                    {formatIdInt(animBelumBayar)}
                  </div>
                </div>
              </div>

              {/* Batang Proporsi & Status Lainnya */}
              <div
                className={`space-y-2 transition-all duration-500 ${
                  cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
                style={{ transitionDelay: '180ms' }}
              >
                <div className={`h-2 w-full rounded-full overflow-hidden flex ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
                  {summary.totalCount > 0 && (
                    <>
                      <div
                        className="h-full bg-[#6ea388] transition-all duration-700"
                        style={{ width: `${(summary.aktifCount / summary.totalCount) * 100}%` }}
                      />
                      <div
                        className="h-full bg-[#d8be7d] transition-all duration-700"
                        style={{ width: `${(summary.nonAktifCount / summary.totalCount) * 100}%` }}
                      />
                      <div
                        className="h-full bg-slate-400 transition-all duration-700"
                        style={{ width: `${(summary.belumRegCount / summary.totalCount) * 100}%` }}
                      />
                      <div
                        className="h-full bg-[#b56553] transition-all duration-700"
                        style={{ width: `${(summary.belumBayarCount / summary.totalCount) * 100}%` }}
                      />
                    </>
                  )}
                </div>
                {summary.otherCount > 0 && (
                  <div className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.03] border-white/10'}`}>
                    <div className={`flex items-center justify-between font-medium ${isLight ? 'text-[#0f2137]' : 'text-slate-200'}`}>
                      <span>Status lainnya</span>
                      <span className="tabular-nums">{formatIdInt(animOther)}</span>
                    </div>
                    <p className={`text-[10px] leading-relaxed ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Total mencakup seluruh status mahasiswa, termasuk status di luar empat kategori yang ditampilkan.
                    </p>
                  </div>
                )}
              </div>

              {/* Sorotan Utama */}
              {highlights.length > 0 && (
                <div
                  className={`p-3.5 rounded-xl border space-y-2 transition-all duration-500 ${
                    isLight
                      ? 'bg-amber-50/70 border-amber-200/80'
                      : 'bg-[#d8be7d]/[0.06] border-[#d8be7d]/20'
                  } ${cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
                  style={{ transitionDelay: '240ms' }}
                >
                  <div className={`text-xs font-semibold ${isLight ? 'text-[#8a6518]' : 'text-[#ebd6a6]'}`}>
                    Sorotan Utama
                  </div>
                  <ul className={`space-y-1.5 text-[11px] leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                    {highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className={`mt-1.5 w-1 h-1 rounded-full shrink-0 ${isLight ? 'bg-[#b48b3e]' : 'bg-[#d8be7d]'}`} />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Tampilkan Menurut */}
              <div
                className={`space-y-1.5 transition-all duration-500 ${
                  cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
                style={{ transitionDelay: '280ms' }}
              >
                <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>Tampilkan menurut</div>
                <div
                  className={`relative grid grid-cols-5 rounded-lg border p-0.5 ${
                    isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/[0.05] border-white/10'
                  }`}
                >
                  <div
                    className={`absolute top-0.5 bottom-0.5 rounded-md border transition-transform duration-300 ease-out ${
                      isLight
                        ? 'bg-white border-slate-300 shadow-xs'
                        : 'bg-[#1f3754] border-[#d8be7d]/35'
                    }`}
                    style={{
                      width: 'calc(20% - 2px)',
                      transform: `translateX(${activeMetricIndex * 100}%)`,
                    }}
                  />
                  {METRIC_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setMetric(opt.key)}
                      className={`relative z-10 py-1.5 text-[10px] font-medium text-center transition-colors active:scale-95 ${
                        metric === opt.key
                          ? isLight
                            ? 'text-[#0f2137]'
                            : 'text-[#f7f2e7]'
                          : isLight
                            ? 'text-slate-500 hover:text-slate-800'
                            : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label === 'Belum Registrasi' ? 'Blm Reg' : opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pengelompokan Per UT Daerah / Per Wilayah & Pencarian */}
              <div
                className={`space-y-2.5 transition-all duration-500 ${
                  cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
                style={{ transitionDelay: '320ms' }}
              >
                <div
                  className={`relative grid grid-cols-2 rounded-lg border p-0.5 ${
                    isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/[0.05] border-white/10'
                  }`}
                >
                  <div
                    className={`absolute top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-md border transition-transform duration-300 ease-out ${
                      isLight
                        ? 'bg-white border-slate-300 shadow-xs'
                        : 'bg-[#1f3754] border-[#d8be7d]/35'
                    }`}
                    style={{
                      transform: groupMode === 'daerah' ? 'translateX(0%)' : 'translateX(100%)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setGroupMode('daerah')}
                    className={`relative z-10 py-1.5 text-xs font-medium transition-colors active:scale-95 ${
                      groupMode === 'daerah'
                        ? isLight
                          ? 'text-[#0f2137]'
                          : 'text-[#f7f2e7]'
                        : isLight
                          ? 'text-slate-500'
                          : 'text-slate-400'
                    }`}
                  >
                    Per UT Daerah
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupMode('wilayah')}
                    className={`relative z-10 py-1.5 text-xs font-medium transition-colors active:scale-95 ${
                      groupMode === 'wilayah'
                        ? isLight
                          ? 'text-[#0f2137]'
                          : 'text-[#f7f2e7]'
                        : isLight
                          ? 'text-slate-500'
                          : 'text-slate-400'
                    }`}
                  >
                    Per Wilayah
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari UT Daerah atau wilayah"
                    className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border focus:outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-[#0f2137] placeholder-slate-400 focus:border-[#3e6896]'
                        : 'bg-white/[0.05] border-white/10 text-[#f4efe4] placeholder-slate-400 focus:border-[#d8be7d]/50'
                    }`}
                  />
                </div>

                {/* Daftar Terbanyak */}
                <div className="space-y-2 pt-1">
                  {groupMode === 'daerah'
                    ? rankedDaerah.slice(0, 15).map((u) => {
                        const val = u[metric] || 0
                        const w = Math.max(2, (val / maxListVal) * 100)
                        return (
                          <button
                            key={u.kodeUpbjj}
                            type="button"
                            onClick={() => handleSelectPoint(u)}
                            className={`w-full text-left space-y-1 p-2 rounded-lg active:scale-[0.99] transition ${
                              isLight ? 'hover:bg-slate-100' : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className={`font-medium ${isLight ? 'text-[#0f2137]' : 'text-[#f4efe4]'}`}>
                                {formatUtUnitName(u.namaUpbjj)}
                              </span>
                              <span className={`tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                                {formatIdInt(val)}
                              </span>
                            </div>
                            <div className={`h-1.5 w-full rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
                              <div
                                className={`h-full rounded-full transition-all duration-700 ${
                                  isLight ? 'bg-[#3e6896]' : 'bg-[#d8be7d]'
                                }`}
                                style={{ width: `${w}%` }}
                              />
                            </div>
                          </button>
                        )
                      })
                    : rankedWilayah.map((wItem) => {
                        const val = wItem[metric] || 0
                        const w = Math.max(2, (val / maxListVal) * 100)
                        return (
                          <button
                            key={wItem.region}
                            type="button"
                            onClick={() => {
                              if (wItem.region !== 'Luar Negeri') {
                                const reg = wItem.region as Exclude<UtRegion, 'Luar Negeri'>
                                setSelectedRegion(selectedRegion === reg ? null : reg)
                              } else {
                                const ln = upbjjList.find((u) => u.kodeUpbjj === '90' || u.region === 'Luar Negeri')
                                if (ln) handleSelectPoint(ln)
                              }
                            }}
                            className={`w-full text-left space-y-1 p-2 rounded-lg active:scale-[0.99] transition ${
                              isLight ? 'hover:bg-slate-100' : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className={`font-medium ${isLight ? 'text-[#0f2137]' : 'text-[#f4efe4]'}`}>
                                {wItem.region}
                              </span>
                              <span className={`tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                                {formatIdInt(val)}
                              </span>
                            </div>
                            <div className={`h-1.5 w-full rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
                              <div
                                className="h-full rounded-full bg-[#6ea388] transition-all duration-700"
                                style={{ width: `${w}%` }}
                              />
                            </div>
                          </button>
                        )
                      })}
                </div>
              </div>

              {/* Unduh Data Lengkap Excel */}
              <div className={`pt-2 border-t ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                <a
                  href={`/api/sebaran-daerah/export?masa=${encodeURIComponent(masa)}`}
                  className={`w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium active:scale-[0.99] transition shadow-sm ${
                    isLight
                      ? 'bg-[#1e3a5f] hover:bg-[#162d4a] border-[#1e3a5f] text-white'
                      : 'bg-[#152b47] hover:bg-[#1c385c] border-[#d8be7d]/35 text-[#f5e6c4]'
                  }`}
                >
                  <Download className={`w-3.5 h-3.5 ${isLight ? 'text-[#f5d78e]' : 'text-[#d8be7d]'}`} />
                  <span>Unduh Data Lengkap (Excel)</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}

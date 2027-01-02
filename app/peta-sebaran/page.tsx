'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Search, X } from 'lucide-react'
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
    <div className="relative h-screen w-screen overflow-hidden bg-[#07111e] text-[#f4efe4]">
      {/* Kepala Halaman Resmi: hanya satu judul persis */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-5 sm:px-7 pt-5 pb-3">
        <h1 className="text-lg sm:text-2xl font-semibold tracking-tight text-[#f7f2e7]">
          Sebaran Mahasiswa Universitas Terbuka
        </h1>
      </header>

      {/* Peta 3D Seluruh Layar */}
      <div className="absolute inset-0">
        <Indonesia3DMap
          points={upbjjList}
          metric={metric}
          selectedKode={selectedPoint?.kodeUpbjj || null}
          selectedRegion={selectedRegion}
          cardOpen={cardOpen}
          fullViewport
          onSelectPoint={handleSelectPoint}
          onSelectRegion={handleSelectRegion}
        />
      </div>

      {/* Penanda kecil "Ringkasan" di tepi kanan saat kartu ditutup */}
      <button
        type="button"
        onClick={() => setCardOpen(true)}
        style={{ backgroundColor: 'rgba(11, 25, 44, 0.96)', writingMode: 'vertical-rl' }}
        className={`fixed z-30 right-0 top-1/2 -translate-y-1/2 px-3 py-3.5 rounded-l-xl border border-r-0 border-[#d8be7d]/40 text-xs font-medium text-[#f4efe4] tracking-wide shadow-[0_8px_24px_rgba(0,0,0,0.6)] transition-all duration-300 ease-out active:scale-95 hover:border-[#d8be7d]/70 ${
          cardOpen
            ? 'translate-x-full opacity-0 pointer-events-none'
            : 'translate-x-0 opacity-100'
        }`}
      >
        Ringkasan
      </button>

      {/* Kartu Ringkasan Melayang (Sisi kanan di komputer, lembar bawah di telepon genggam) */}
      <aside
        style={{ backgroundColor: 'rgba(8, 19, 34, 0.95)' }}
        className={`fixed z-30 backdrop-blur-xl border border-[#d8be7d]/20 shadow-[0_24px_60px_rgba(2,6,14,0.8)] text-[#f4efe4] flex flex-col overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]
          bottom-0 left-0 right-0 max-h-[70vh] rounded-t-2xl
          md:top-16 md:bottom-4 md:left-auto md:right-4 md:w-[395px] md:max-h-none md:rounded-2xl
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
            background:
              'linear-gradient(90deg, rgba(216,190,125,0.08) 0%, rgba(216,190,125,0.65) 50%, rgba(216,190,125,0.08) 100%)',
          }}
        />

        {/* Kepala Kartu dengan tanda silang tetap di pojok kanan atas */}
        <div
          className="shrink-0 px-5 pt-4 pb-3.5 border-b border-white/10 flex items-start justify-between gap-3"
          style={{ backgroundColor: 'rgba(9, 22, 39, 0.98)' }}
        >
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight text-[#faf5ea]">
              {selectedPoint
                ? formatUtUnitName(selectedPoint.namaUpbjj)
                : selectedRegion
                  ? `Wilayah ${selectedRegion}`
                  : 'Seluruh UT Daerah'}
            </h2>
            <p className="text-xs text-slate-300/90 mt-0.5">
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
            className="shrink-0 p-1.5 rounded-lg border border-white/15 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 hover:border-[#d8be7d]/40 active:scale-95 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Isi Kartu dapat digulir dengan scrollbar gelap yang rapi */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/15 hover:[&::-webkit-scrollbar-thumb]:bg-[#d8be7d]/40">
          {selectedPoint ? (
            /* Rincian UT terpilih */
            <div className="space-y-4 animate-[fadeSlide_0.35s_ease-out]">
              <button
                type="button"
                onClick={() => setSelectedPoint(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e5cfa0] hover:text-[#f5e6c4] active:scale-95 transition"
              >
                <span>←</span>
                <span>
                  Kembali ke ringkasan {selectedRegion ? `wilayah ${selectedRegion}` : 'seluruh UT Daerah'}
                </span>
              </button>

              <div
                className="p-4 rounded-xl border border-[#d8be7d]/25 shadow-inner"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(24,49,80,0.75) 0%, rgba(12,26,45,0.92) 100%)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">Total Mahasiswa</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#6ea388]/20 text-[#9ad0b3] border border-[#6ea388]/35 tabular-nums">
                    Aktif {formatIdPct(selectedPoint.aktifCount, selectedPoint.totalCount)}
                  </span>
                </div>
                <div className="text-3xl font-bold tracking-tight text-[#faf5ea] mt-1 tabular-nums">
                  {formatIdInt(selectedPoint.totalCount)}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-[#6ea388]">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Aktif</span>
                    <span className="text-[10px] text-[#89bfa1] font-medium tabular-nums">
                      {formatIdPct(selectedPoint.aktifCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
                    {formatIdInt(selectedPoint.aktifCount)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-[#d8be7d]">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Non-Aktif</span>
                    <span className="text-[10px] text-[#e2c987] font-medium tabular-nums">
                      {formatIdPct(selectedPoint.nonAktifCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
                    {formatIdInt(selectedPoint.nonAktifCount)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-slate-400">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Belum Registrasi</span>
                    <span className="text-[10px] text-slate-300 font-medium tabular-nums">
                      {formatIdPct(selectedPoint.belumRegCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
                    {formatIdInt(selectedPoint.belumRegCount)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-[#c97a68]">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Belum Bayar</span>
                    <span className="text-[10px] text-[#df9686] font-medium tabular-nums">
                      {formatIdPct(selectedPoint.belumBayarCount, selectedPoint.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
                    {formatIdInt(selectedPoint.belumBayarCount)}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#e7decb]">Rincian Program Studi</span>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {selectedPoint.prodiBreakdown.length} program studi
                  </span>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/15">
                  {[...selectedPoint.prodiBreakdown]
                    .sort((a, b) => b.totalCount - a.totalCount)
                    .map((pb) => {
                      const pbTotal = pb.totalCount || pb.belumBayarCount
                      const pct = selectedPoint.totalCount > 0 ? Math.max(2, (pbTotal / selectedPoint.totalCount) * 100) : 0
                      return (
                        <div
                          key={`${pb.prodiCode}-${pb.fakultasCode || ''}`}
                          className="p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 text-xs space-y-1.5 transition"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#f4efe4] truncate">{pb.prodiName}</span>
                            <span className="font-semibold text-[#f5e6c4] tabular-nums shrink-0">
                              {formatIdInt(pbTotal)}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-2">
                            <span>Aktif {formatIdInt(pb.aktifCount)}</span>
                            <span>·</span>
                            <span>Non-Aktif {formatIdInt(pb.nonAktifCount)}</span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#d8be7d]/80"
                              style={{ width: `${Math.min(100, pct * 2.2)}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10">
                <a
                  href={`/api/sebaran-daerah/export?masa=${encodeURIComponent(masa)}&upbjj=${encodeURIComponent(selectedPoint.kodeUpbjj)}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#152b47] hover:bg-[#1c385c] border border-[#d8be7d]/35 text-xs font-medium text-[#f5e6c4] active:scale-[0.99] transition shadow-sm"
                >
                  <Download className="w-3.5 h-3.5 text-[#d8be7d]" />
                  <span>Unduh Rincian {formatUtUnitName(selectedPoint.namaUpbjj)} (Excel)</span>
                </a>
              </div>
            </div>
          ) : (
            /* Ringkasan Keseluruhan / Wilayah */
            <div className="space-y-4">
              {/* Total Mahasiswa */}
              <div
                className={`p-4 rounded-xl border border-[#d8be7d]/25 shadow-inner transition-all duration-500 ${
                  cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
                style={{
                  transitionDelay: '60ms',
                  background:
                    'linear-gradient(135deg, rgba(24,49,80,0.75) 0%, rgba(12,26,45,0.92) 100%)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">Total Mahasiswa</span>
                  {!loading && summary.totalCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#6ea388]/20 text-[#9ad0b3] border border-[#6ea388]/35 tabular-nums">
                      Aktif {formatIdPct(summary.aktifCount, summary.totalCount)}
                    </span>
                  )}
                </div>
                <div className="text-3xl font-bold tracking-tight text-[#faf5ea] mt-1 tabular-nums">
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
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-[#6ea388]">
                  <div className="flex items-center justify-between gap-1 text-[11px] text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#6ea388]" />
                      <span>Aktif</span>
                    </span>
                    <span className="text-[10px] text-[#89bfa1] font-medium tabular-nums">
                      {formatIdPct(summary.aktifCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
                    {formatIdInt(animAktif)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-[#d8be7d]">
                  <div className="flex items-center justify-between gap-1 text-[11px] text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#d8be7d]" />
                      <span>Non-Aktif</span>
                    </span>
                    <span className="text-[10px] text-[#e2c987] font-medium tabular-nums">
                      {formatIdPct(summary.nonAktifCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
                    {formatIdInt(animNonAktif)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-slate-400">
                  <div className="flex items-center justify-between gap-1 text-[11px] text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                      <span>Belum Registrasi</span>
                    </span>
                    <span className="text-[10px] text-slate-300 font-medium tabular-nums">
                      {formatIdPct(summary.belumRegCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
                    {formatIdInt(animBelumReg)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 border-t-2 border-t-[#c97a68]">
                  <div className="flex items-center justify-between gap-1 text-[11px] text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#c97a68]" />
                      <span>Belum Bayar</span>
                    </span>
                    <span className="text-[10px] text-[#df9686] font-medium tabular-nums">
                      {formatIdPct(summary.belumBayarCount, summary.totalCount)}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-[#faf5ea] mt-1 tabular-nums">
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
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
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
                  <div className="p-2.5 rounded-lg bg-white/[0.03] border border-white/8 text-[11px] space-y-1">
                    <div className="flex items-center justify-between text-slate-200 font-medium">
                      <span>Status lainnya</span>
                      <span className="tabular-nums">{formatIdInt(animOther)}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Total mencakup seluruh status mahasiswa, termasuk status di luar empat kategori yang ditampilkan.
                    </p>
                  </div>
                )}
              </div>

              {/* Sorotan Utama */}
              {highlights.length > 0 && (
                <div
                  className={`p-3.5 rounded-xl bg-[#d8be7d]/[0.06] border border-[#d8be7d]/20 space-y-2 transition-all duration-500 ${
                    cardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                  }`}
                  style={{ transitionDelay: '240ms' }}
                >
                  <div className="text-xs font-semibold text-[#ebd6a6]">Sorotan Utama</div>
                  <ul className="space-y-1.5 text-[11px] text-slate-200 leading-relaxed">
                    {highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1 h-1 rounded-full bg-[#d8be7d] shrink-0" />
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
                <div className="text-xs text-slate-300">Tampilkan menurut</div>
                <div className="relative grid grid-cols-5 rounded-lg bg-white/[0.05] border border-white/10 p-0.5">
                  <div
                    className="absolute top-0.5 bottom-0.5 rounded-md bg-[#1f3754] border border-[#d8be7d]/35 transition-transform duration-300 ease-out"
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
                        metric === opt.key ? 'text-[#f7f2e7]' : 'text-slate-400 hover:text-slate-200'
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
                <div className="relative grid grid-cols-2 rounded-lg bg-white/[0.05] border border-white/10 p-0.5">
                  <div
                    className="absolute top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-md bg-[#1f3754] border border-[#d8be7d]/35 transition-transform duration-300 ease-out"
                    style={{
                      transform: groupMode === 'daerah' ? 'translateX(0%)' : 'translateX(100%)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setGroupMode('daerah')}
                    className={`relative z-10 py-1.5 text-xs font-medium transition-colors active:scale-95 ${
                      groupMode === 'daerah' ? 'text-[#f7f2e7]' : 'text-slate-400'
                    }`}
                  >
                    Per UT Daerah
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupMode('wilayah')}
                    className={`relative z-10 py-1.5 text-xs font-medium transition-colors active:scale-95 ${
                      groupMode === 'wilayah' ? 'text-[#f7f2e7]' : 'text-slate-400'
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
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white/[0.05] border border-white/10 text-[#f4efe4] placeholder-slate-400 focus:outline-none focus:border-[#d8be7d]/50"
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
                            className="w-full text-left space-y-1 p-2 rounded-lg hover:bg-white/[0.05] active:scale-[0.99] transition"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#f4efe4]">{formatUtUnitName(u.namaUpbjj)}</span>
                              <span className="text-slate-300 tabular-nums">{formatIdInt(val)}</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#d8be7d] transition-all duration-700"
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
                              }
                            }}
                            className="w-full text-left space-y-1 p-2 rounded-lg hover:bg-white/[0.05] active:scale-[0.99] transition"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#f4efe4]">{wItem.region}</span>
                              <span className="text-slate-300 tabular-nums">{formatIdInt(val)}</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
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
              <div className="pt-2 border-t border-white/10">
                <a
                  href={`/api/sebaran-daerah/export?masa=${encodeURIComponent(masa)}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#152b47] hover:bg-[#1c385c] border border-[#d8be7d]/35 text-xs font-medium text-[#f5e6c4] active:scale-[0.99] transition shadow-sm"
                >
                  <Download className="w-3.5 h-3.5 text-[#d8be7d]" />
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

'use client'

import { useEffect, useState, useCallback } from 'react'
import { Cog, Wrench, Clock, CheckCircle2, Activity, Pause, Play } from 'lucide-react'

interface MaintenanceInteractiveProps {
  title: string
  message: string
  estimatedDone: string | null
}

const CHECK_INTERVAL_SEC = 30

export function MaintenanceInteractive({
  title,
  message,
  estimatedDone,
}: MaintenanceInteractiveProps) {
  const [turboSpin, setTurboSpin] = useState(false)
  const [autoMonitor, setAutoMonitor] = useState(true)
  const [countdown, setCountdown] = useState(CHECK_INTERVAL_SEC)
  const [checking, setChecking] = useState(false)
  const [lastCheckedText, setLastCheckedText] = useState<string | null>(null)
  const [restored, setRestored] = useState(false)

  const checkServiceStatus = useCallback(async () => {
    if (checking || restored) return
    try {
      setChecking(true)
      const res = await fetch('/api/maintenance', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()

      if (data?.isMaintenance === false) {
        setRestored(true)
        setLastCheckedText('Layanan sudah kembali normal. Mengalihkan...')
        setTimeout(() => {
          window.location.assign('/')
        }, 900)
        return
      }

      const now = new Date()
      const timeStr = now.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      setLastCheckedText(`Terakhir diperiksa pukul ${timeStr} WIB — pemeliharaan masih berlangsung`)
      setCountdown(CHECK_INTERVAL_SEC)
    } catch {
      setLastCheckedText('Gagal memeriksa status layanan. Silakan coba sesaat lagi.')
    } finally {
      setChecking(false)
    }
  }, [checking, restored])

  useEffect(() => {
    if (!autoMonitor || restored) return
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void checkServiceStatus()
          return CHECK_INTERVAL_SEC
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [autoMonitor, restored, checkServiceStatus])

  return (
    <div className="px-6 sm:px-14 py-10 sm:py-14 flex flex-col items-center text-center space-y-7">
      {/* Interactive Animated Icon */}
      <button
        type="button"
        onClick={() => setTurboSpin((prev) => !prev)}
        title="Klik untuk mengubah kecepatan animasi"
        className="group relative w-24 h-24 rounded-3xl bg-[#002B49] text-amber-300 flex items-center justify-center shadow-xl shadow-blue-950/20 transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#005691] focus:ring-offset-2"
      >
        <Cog
          className={`w-12 h-12 animate-spin ${
            turboSpin ? '[animation-duration:1.5s]' : '[animation-duration:8s]'
          }`}
        />
        <span className="w-7 h-7 rounded-xl bg-[#005691] text-white border-2 border-white shadow-md flex items-center justify-center absolute -bottom-2 -right-2 animate-bounce [animation-duration:2.4s]">
          <Wrench className="w-3.5 h-3.5" />
        </span>
      </button>

      {/* Vertical Title & Description */}
      <div className="space-y-3 max-w-2xl">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
          {title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{message}</p>
      </div>

      {/* Estimated Completion */}
      {estimatedDone && (
        <div className="w-full max-w-xl px-5 py-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-sm flex items-center justify-center gap-2.5">
          <Clock className="w-4 h-4 text-[#005691] shrink-0" />
          <span>
            <strong className="font-semibold text-slate-900">Perkiraan Selesai:</strong>{' '}
            {estimatedDone}
          </span>
        </div>
      )}

      {/* Interactive Live Status Monitor */}
      <div className="w-full max-w-xl rounded-2xl border border-slate-200/90 bg-slate-50/70 p-5 space-y-4">
        <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              restored
                ? 'w-full bg-emerald-500'
                : 'w-2/5 bg-gradient-to-r from-[#002B49] via-[#005691] to-amber-400 animate-pulse'
            }`}
          />
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void checkServiceStatus()}
            disabled={checking || restored}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] active:scale-[0.99] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
          >
            {restored ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            ) : (
              <Activity className={`w-4 h-4 text-amber-300 ${checking ? 'animate-pulse' : ''}`} />
            )}
            <span>
              {restored
                ? 'Layanan Kembali Normal'
                : checking
                ? 'Memeriksa Status...'
                : 'Periksa Status Layanan'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAutoMonitor((prev) => !prev)}
            disabled={restored}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold transition"
          >
            {autoMonitor ? (
              <>
                <Pause className="w-3.5 h-3.5 text-slate-500" />
                <span>Pantau Otomatis ({countdown}d)</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-[#005691]" />
                <span>Aktifkan Pantau Otomatis</span>
              </>
            )}
          </button>
        </div>

        <p className="text-xs text-slate-500">
          {lastCheckedText ||
            (autoMonitor
              ? `Halaman akan memeriksa ketersediaan layanan secara otomatis setiap ${CHECK_INTERVAL_SEC} detik.`
              : 'Pemantauan otomatis dijeda. Tekan tombol di atas untuk memeriksa ketersediaan layanan.')}
        </p>
      </div>
    </div>
  )
}


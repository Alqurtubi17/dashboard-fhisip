'use client'

import { useState } from 'react'
import { Cog, Wrench, Clock } from 'lucide-react'

interface MaintenanceInteractiveProps {
  title: string
  message: string
  estimatedDone: string | null
}

export function MaintenanceInteractive({
  title,
  message,
  estimatedDone,
}: MaintenanceInteractiveProps) {
  const [turboSpin, setTurboSpin] = useState(false)

  return (
    <div className="px-6 sm:px-14 py-12 sm:py-16 flex flex-col items-center text-center space-y-7">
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

      {/* Subtle Progress Bar & Calm Note */}
      <div className="w-full max-w-xl pt-2 space-y-3">
        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#002B49] via-[#005691] to-amber-400 animate-pulse" />
        </div>
        <p className="text-xs sm:text-sm text-slate-500">
          Terima kasih atas kesabaran Anda. Layanan akan segera kembali normal.
        </p>
      </div>
    </div>
  )
}

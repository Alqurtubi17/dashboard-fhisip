import { Cog, Wrench, Clock, Sparkles } from 'lucide-react'
import { getMaintenanceState } from '@/lib/maintenance'
import { FhisipLogo } from '@/components/ui/fhisip-logo'

export const dynamic = 'force-dynamic'

export default function MaintenanceNoticePage() {
  const state = getMaintenanceState()

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-gradient-to-br from-[#001529] via-[#002B49] to-[#003F6E] p-4 sm:p-6 overflow-hidden">
      {/* Ambient Background Glows */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-amber-400/10 blur-3xl animate-pulse" />
      <div className="pointer-events-none absolute -bottom-28 -right-24 w-[28rem] h-[28rem] rounded-full bg-sky-400/15 blur-3xl animate-pulse" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      <div className="relative z-10 max-w-lg w-full">
        <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_24px_70px_-15px_rgba(0,0,0,0.45)] border border-white/25 overflow-hidden">
          {/* Top Accent Gradient Strip */}
          <div className="h-1.5 w-full bg-gradient-to-r from-[#002B49] via-amber-400 to-[#005691]" />

          <div className="p-7 sm:p-9 text-center space-y-6">
            {/* Brand Pill */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-100/90 border border-slate-200/80">
              <FhisipLogo className="w-6 h-6" variant="gold" />
              <span className="text-[11px] font-bold tracking-wider uppercase text-[#002B49]">
                FHISIP Universitas Terbuka
              </span>
            </div>

            {/* Animated Illustration Cluster */}
            <div className="relative mx-auto w-32 h-28 flex items-center justify-center">
              {/* Outer pulsing halo */}
              <div className="absolute w-24 h-24 rounded-full bg-amber-400/15 animate-ping [animation-duration:2.8s]" />
              <div className="absolute w-24 h-24 rounded-full bg-gradient-to-br from-[#002B49]/10 to-amber-400/20 border border-amber-300/40" />

              {/* Main rotating gear */}
              <div className="relative z-10 w-16 h-16 rounded-2xl bg-gradient-to-br from-[#002B49] to-[#004A7C] shadow-lg shadow-blue-950/25 flex items-center justify-center text-amber-300">
                <Cog className="w-9 h-9 animate-spin [animation-duration:8s]" />
              </div>

              {/* Secondary counter-floating wrench badge */}
              <div className="absolute -right-0.5 bottom-2 z-20 w-10 h-10 rounded-xl bg-amber-400 text-[#002B49] shadow-md flex items-center justify-center animate-bounce [animation-duration:2.4s]">
                <Wrench className="w-5 h-5" />
              </div>

              {/* Subtle floating sparkle */}
              <div className="absolute left-1 top-2 z-20 w-7 h-7 rounded-lg bg-white shadow-sm border border-slate-100 text-sky-600 flex items-center justify-center animate-pulse">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>

            {/* Title & Message */}
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Pembaruan Layanan Berlangsung</span>
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-snug">
                {state.title || 'Sistem Sedang Dalam Pemeliharaan'}
              </h1>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
                {state.message ||
                  'Kami sedang melakukan pembaruan fitur dan peningkatan layanan agar pengalaman Anda semakin optimal. Silakan kunjungi kembali beberapa saat lagi.'}
              </p>
            </div>

            {/* Estimated Completion (if configured) */}
            {state.estimatedDone && (
              <div className="mx-auto max-w-sm p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50/70 border border-amber-200/90 text-amber-950 text-xs flex items-center justify-center gap-2.5">
                <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-pulse" />
                <span>
                  <strong className="font-bold">Perkiraan Selesai:</strong> {state.estimatedDone}
                </span>
              </div>
            )}

            {/* Animated Progress Bar */}
            <div className="space-y-2 pt-1">
              <div className="h-1.5 w-full max-w-xs mx-auto rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#002B49] via-amber-400 to-[#005691] animate-[pulse_1.8s_ease-in-out_infinite]" />
              </div>
              <p className="text-[11px] text-slate-400 font-medium">
                Terima kasih atas kesabaran Anda. Layanan akan segera kembali normal.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

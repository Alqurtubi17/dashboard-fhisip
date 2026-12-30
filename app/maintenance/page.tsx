import { Cog, Wrench, Clock } from 'lucide-react'
import { getMaintenanceState } from '@/lib/maintenance'
import { FhisipLogo } from '@/components/ui/fhisip-logo'

export const dynamic = 'force-dynamic'

export default function MaintenanceNoticePage() {
  const state = getMaintenanceState()

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-gradient-to-br from-[#001529] via-[#002B49] to-[#003F6E] px-4 py-8 sm:px-6 overflow-hidden">
      {/* Subtle Grid Pattern */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      <div className="relative z-10 max-w-2xl w-full">
        <div className="bg-white rounded-3xl shadow-[0_24px_70px_-15px_rgba(0,0,0,0.45)] border border-slate-200/80 overflow-hidden">
          {/* Top Brand Bar */}
          <div className="px-7 sm:px-10 py-5 border-b border-slate-100 flex items-center justify-between gap-4 bg-slate-50/60">
            <div className="flex items-center gap-3">
              <FhisipLogo className="w-9 h-9 shrink-0" variant="gold" />
              <div>
                <p className="text-xs font-bold tracking-wide uppercase text-[#002B49]">
                  FHISIP Universitas Terbuka
                </p>
                <p className="text-[11px] text-slate-500">
                  Layanan Informasi &amp; Administrasi Akademik
                </p>
              </div>
            </div>

            {/* Subtle Animated Status Icon */}
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span className="hidden sm:inline">Pemeliharaan Sistem</span>
            </div>
          </div>

          {/* Main Content */}
          <div className="px-7 sm:px-10 py-8 sm:py-10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-6">
              {/* Animated Icon Container */}
              <div className="relative w-16 h-16 rounded-2xl bg-[#002B49] text-amber-300 flex items-center justify-center shrink-0 shadow-md shadow-blue-950/15">
                <Cog className="w-8 h-8 animate-spin [animation-duration:9s]" />
                <Wrench className="w-4 h-4 text-white absolute -bottom-1 -right-1 p-0.5 rounded-md bg-[#005691] border border-white/80 shadow-sm animate-bounce [animation-duration:2.6s]" />
              </div>

              <div className="space-y-2.5 flex-1">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                  {state.title || 'Sistem Sedang Dalam Pemeliharaan'}
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {state.message ||
                    'Kami sedang melakukan pembaruan fitur dan pemeliharaan sistem untuk meningkatkan kualitas layanan. Silakan kunjungi kembali beberapa saat lagi.'}
                </p>
              </div>
            </div>

            {state.estimatedDone && (
              <div className="px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-sm flex items-center gap-3">
                <Clock className="w-4 h-4 text-[#005691] shrink-0" />
                <div>
                  <span className="font-semibold text-slate-900">Perkiraan Selesai:</span>{' '}
                  <span>{state.estimatedDone}</span>
                </div>
              </div>
            )}

            {/* Footer Progress & Note */}
            <div className="pt-2 space-y-3">
              <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#002B49] via-[#005691] to-amber-400 animate-pulse" />
              </div>
              <p className="text-xs text-slate-500">
                Terima kasih atas kesabaran Anda. Layanan akan segera kembali normal.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

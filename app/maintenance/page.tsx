import Link from 'next/link'
import { Wrench, Clock, RefreshCw, ShieldCheck } from 'lucide-react'
import { getMaintenanceState } from '@/lib/maintenance'

export const dynamic = 'force-dynamic'

export default function MaintenanceNoticePage() {
  const state = getMaintenanceState()

  return (
    <div className="min-h-screen ut-bg-pattern flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-3xl shadow-xl border border-slate-200/90 overflow-hidden">
        <div className="bg-[#002B49] px-6 py-5 text-white flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-amber-300 shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
              FHISIP Universitas Terbuka
            </p>
            <h1 className="text-base sm:text-lg font-bold text-white leading-snug">
              {state.title || 'Sistem Sedang Dalam Pemeliharaan'}
            </h1>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-5 text-sm">
          <p className="text-slate-600 leading-relaxed">
            {state.message ||
              'Kami sedang melakukan pembaruan fitur dan pemeliharaan sistem untuk meningkatkan kualitas layanan. Silakan kembali beberapa saat lagi.'}
          </p>

          {state.estimatedDone && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-semibold">Perkiraan Selesai:</span> {state.estimatedDone}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <a
              href="/"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang Halaman</span>
            </a>

            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold transition"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>Masuk Administrator</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}


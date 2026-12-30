import { getMaintenanceState } from '@/lib/maintenance'
import { MaintenanceInteractive } from '@/components/maintenance/maintenance-interactive'

export const dynamic = 'force-dynamic'

export default function MaintenanceNoticePage() {
  const state = getMaintenanceState()

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-gradient-to-br from-[#001529] via-[#002B49] to-[#003F6E] px-4 py-8 sm:px-8 overflow-hidden">
      {/* Subtle Grid Pattern */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      <div className="relative z-10 w-full md:w-3/4 max-w-5xl">
        <div className="bg-white rounded-3xl shadow-[0_24px_70px_-15px_rgba(0,0,0,0.45)] border border-slate-200/80 overflow-hidden">
          <MaintenanceInteractive
            title={state.title || 'Sistem Sedang Dalam Pemeliharaan'}
            message={
              state.message ||
              'Kami sedang melakukan pembaruan fitur dan pemeliharaan sistem untuk meningkatkan kualitas layanan. Silakan kunjungi kembali beberapa saat lagi.'
            }
            estimatedDone={state.estimatedDone || null}
          />
        </div>
      </div>
    </div>
  )
}

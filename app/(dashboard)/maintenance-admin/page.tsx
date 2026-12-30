'use client'

import { useEffect, useState } from 'react'
import { Wrench, Power, Save, ExternalLink, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from 'lucide-react'
import { PageBanner } from '@/components/ui/page-banner'

type MaintenanceState = {
  enabled: boolean
  title: string
  message: string
  estimatedDone: string
  updatedAt: string
  updatedBy: string
}

export default function MaintenanceAdminPage() {
  const [state, setState] = useState<MaintenanceState>({
    enabled: false,
    title: 'Sistem Sedang Dalam Pemeliharaan',
    message:
      'Kami sedang melakukan pembaruan fitur dan pemeliharaan sistem untuk meningkatkan kualitas layanan. Silakan kembali beberapa saat lagi.',
    estimatedDone: '',
    updatedAt: '',
    updatedBy: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setNotice({ text, type })
    setTimeout(() => setNotice(null), 4000)
  }

  const loadState = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/maintenance', { cache: 'no-store' })
      if (res.ok) {
        const json = await res.json()
        setState(json)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    document.title = 'Pemeliharaan Sistem | FHISIP'
    loadState()
  }, [])

  const handleToggle = async () => {
    try {
      setSaving(true)
      const nextEnabled = !state.enabled
      const res = await fetch('/api/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...state,
          enabled: nextEnabled,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        showNotice(json.error || 'Gagal mengubah status pemeliharaan.', 'error')
        return
      }
      setState(json.data)
      showNotice(json.message || 'Status pemeliharaan diperbarui.', 'success')
    } catch {
      showNotice('Terjadi kendala koneksi saat memperbarui status.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSaving(true)
      const res = await fetch('/api/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      })
      const json = await res.json()
      if (!res.ok) {
        showNotice(json.error || 'Gagal menyimpan pengaturan pemeliharaan.', 'error')
        return
      }
      setState(json.data)
      showNotice('Pengaturan pesan pemeliharaan berhasil disimpan.', 'success')
    } catch {
      showNotice('Terjadi kendala koneksi saat menyimpan pengaturan.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageBanner
        title="Pemeliharaan Sistem"
        description="Aktifkan mode pemeliharaan sementara saat melakukan pembaruan fitur atau migrasi data."
      />

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Status & Quick Toggle Card */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              state.enabled
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                {loading
                  ? 'Memuat status sistem...'
                  : state.enabled
                  ? 'Mode Pemeliharaan Sedang Aktif'
                  : 'Sistem Berjalan Normal'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              {state.enabled
                ? 'Pengguna selain Super Admin saat ini diarahkan ke halaman pemeliharaan.'
                : 'Seluruh pengguna (Mahasiswa, Program Studi, dan Akademik) dapat mengakses sistem seperti biasa.'}
            </p>
            {state.updatedAt && (
              <p className="text-[11px] text-slate-400 mt-1">
                Terakhir diubah oleh {state.updatedBy || 'Super Admin'} pada{' '}
                {new Date(state.updatedAt).toLocaleString('id-ID')}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/maintenance"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Pratinjau Halaman</span>
          </a>

          <button
            type="button"
            disabled={loading || saving}
            onClick={handleToggle}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition shadow-xs disabled:opacity-50 ${
              state.enabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
            }`}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
            <span>{state.enabled ? 'Nonaktifkan Pemeliharaan' : 'Aktifkan Pemeliharaan'}</span>
          </button>
        </div>
      </div>

      {/* Super Admin Info */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#002B49] shrink-0" />
        <span>
          Selama mode pemeliharaan aktif, akun <strong>Super Admin</strong> tetap dapat mengakses seluruh halaman dan fitur untuk melakukan pembaruan atau migrasi.
        </span>
      </div>

      {/* Message Customization Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4 text-xs"
      >
        <div>
          <h3 className="font-bold text-slate-900 text-sm">Pesan Halaman Pemeliharaan</h3>
          <p className="text-slate-500 mt-0.5">
            Atur informasi yang ditampilkan kepada pengguna saat sistem sedang diperbarui.
          </p>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Judul Pemberitahuan</label>
          <input
            type="text"
            required
            value={state.title}
            onChange={(e) => setState((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="Sistem Sedang Dalam Pemeliharaan"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#002B49]/20"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Pesan untuk Pengguna</label>
          <textarea
            rows={3}
            required
            value={state.message}
            onChange={(e) => setState((prev) => ({ ...prev, message: e.target.value }))}
            placeholder="Kami sedang melakukan pembaruan fitur..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#002B49]/20"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Perkiraan Selesai (Opsional)
          </label>
          <input
            type="text"
            value={state.estimatedDone}
            onChange={(e) => setState((prev) => ({ ...prev, estimatedDone: e.target.value }))}
            placeholder="Contoh: 30 Desember 2026 pukul 12.00 WIB"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#002B49]/20"
          />
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={loading || saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold transition shadow-xs disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Simpan Pengaturan</span>
          </button>
        </div>
      </form>
    </div>
  )
}


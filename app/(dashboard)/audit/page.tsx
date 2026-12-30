'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Search, Monitor, User, Globe, Activity, RefreshCw, Trash2, AlertTriangle, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { Pagination } from '@/components/ui/pagination'
import { PageBanner } from '@/components/ui/page-banner'

type AuditLogItem = {
  id: string
  userId: string | null
  action: string
  ip: string | null
  browser: string | null
  createdAt: string
  user: {
    id: string
    name: string
    email: string
    role: { name: string }
  } | null
}

function formatIp(rawIp: string | null): string {
  if (!rawIp || rawIp === '::1' || rawIp === '127.0.0.1' || rawIp === '::ffff:127.0.0.1') {
    return '127.0.0.1 (Lokal)'
  }
  return rawIp
}

function parseUserAgent(ua: string | null): string {
  if (!ua) return 'Perangkat Tidak Dikenal'

  let os = 'Unknown OS'
  if (ua.includes('Windows NT 10.0')) os = 'Windows 10/11'
  else if (ua.includes('Windows NT 6.3')) os = 'Windows 8.1'
  else if (ua.includes('Windows NT 6.1')) os = 'Windows 7'
  else if (ua.includes('Mac OS X')) os = 'macOS'
  else if (ua.includes('Android')) os = 'Android'
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS'
  else if (ua.includes('Linux')) os = 'Linux'

  let browser = 'Browser'
  if (ua.includes('Edg/')) browser = 'Edge'
  else if (ua.includes('Chrome/')) browser = 'Chrome'
  else if (ua.includes('Firefox/')) browser = 'Firefox'
  else if (ua.includes('Safari/')) browser = 'Safari'

  return `${browser} • ${os}`
}

import { useDebounce } from '@/hooks/useDebounce'

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([])
  const [totalLogs, setTotalLogs] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [mounted, setMounted] = useState(false)
  const [resetModalOpen, setResetModalOpen] = useState(false)
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3500)
  }

  useEffect(() => {
    setMounted(true)
  }, [])

  const fetchLogs = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(pageSize),
        search: debouncedSearch,
      })
      const res = await fetch(`/api/audit?${params.toString()}`, { cache: 'no-store' })
      if (res.ok) {
        const json = await res.json()
        setLogs(json.items || [])
        setTotalLogs(json.total ?? 0)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleResetLogs = () => {
    setResetModalOpen(true)
  }

  const confirmResetLogs = async () => {
    setResetSubmitting(true)
    try {
      const res = await fetch('/api/audit', { method: 'DELETE' })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setLogs([])
        setTotalLogs(0)
        setCurrentPage(1)
        setResetModalOpen(false)
        showToast('Seluruh riwayat catatan aktivitas berhasil dibersihkan.', 'success')
      } else {
        showToast(json.error || 'Gagal membersihkan catatan aktivitas.', 'error')
      }
    } catch {
      showToast('Terjadi gangguan koneksi saat membersihkan catatan aktivitas.', 'error')
    } finally {
      setResetSubmitting(false)
    }
  }

  useEffect(() => {
    fetchLogs()
  }, [currentPage, pageSize, debouncedSearch])

  const handleSearchChange = (val: string) => {
    setSearch(val)
    setCurrentPage(1)
  }

  const paginatedLogs = logs

  const getActionBadge = (action: string) => {
    const act = action.toUpperCase()
    if (act.startsWith('TAMBAH') || act.startsWith('CREATE')) {
      return 'bg-blue-50 text-blue-700 border-blue-200'
    }
    if (act.startsWith('EDIT') || act.startsWith('UPDATE')) {
      return 'bg-amber-50 text-amber-700 border-amber-200'
    }
    if (act.startsWith('HAPUS') || act.startsWith('DELETE')) {
      return 'bg-rose-50 text-rose-700 border-rose-200'
    }
    if (act.startsWith('LOGIN')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    }
    return 'bg-slate-100 text-slate-700 border-slate-200'
  }

  return (
    <div className="space-y-6">
      <PageBanner
        title="Catatan Aktivitas"
        description="Riwayat aktivitas pengguna dan sesi masuk pada sistem administrasi FHISIP Universitas Terbuka."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Cari aksi, nama user, atau IP..."
            className="input pl-10"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
          <button
            onClick={handleResetLogs}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Bersihkan Catatan</span>
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-5 py-3 font-medium">Aksi</th>
                <th className="px-5 py-3 font-medium">Pengguna</th>
                <th className="px-5 py-3 font-medium">IP Address</th>
                <th className="px-5 py-3 font-medium">Perangkat & Browser</th>
                <th className="px-5 py-3 font-medium">Waktu</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    Memuat data audit log...
                  </td>
                </tr>
              )}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    Belum ada catatan aktivitas.
                  </td>
                </tr>
              )}
              {paginatedLogs.map((log) => (
                <tr key={log.id} className="border-t border-slate-100">
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getActionBadge(
                        log.action
                      )}`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    {log.user ? (
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                          <User className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-700">{log.user.name}</p>
                          <p className="text-xs text-slate-400">{log.user.email}</p>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Sistem / Tamu</span>
                    )}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-700 font-medium">
                    <div className="flex items-center gap-1.5" title={log.ip || '127.0.0.1'}>
                      <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>{formatIp(log.ip)}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600 max-w-xs" title={log.browser || 'Unknown'}>
                    <div className="flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-medium">{parseUserAgent(log.browser)}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && (
          <Pagination
            currentPage={currentPage}
            totalItems={totalLogs}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
          />
        )}
      </div>

      {mounted && toast && createPortal(
        <div className="fixed bottom-5 right-5 z-[120] animate-in fade-in slide-in-from-bottom-3">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-xs font-semibold ${
              toast.type === 'success'
                ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
                : 'bg-rose-950 text-rose-50 border-rose-800'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>,
        document.body
      )}

      {mounted && resetModalOpen && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">Bersihkan Catatan Aktivitas?</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Seluruh riwayat catatan aktivitas akan dihapus secara permanen dan tidak dapat dikembalikan.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                disabled={resetSubmitting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmResetLogs}
                disabled={resetSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition disabled:opacity-60"
              >
                {resetSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Bersihkan Semua</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  KeyRound,
  Link2,
  Plus,
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Edit2,
  Trash2,
  Code2,
  ShieldCheck,
  AlertCircle,
  Info,
  HelpCircle,
  Check,
  Search,
} from 'lucide-react'
import { Pagination } from '@/components/ui/pagination'
import { PageBanner } from '@/components/ui/page-banner'
import { useDebounce } from '@/hooks/useDebounce'

type Provider = {
  id: string
  name: string
  loginUrl: string
  authPayloadJson: string
  tokenResponseKey: string
  contentType: string
  graphqlQuery?: string | null
  headerName: string
  headerPrefix: string
  cachedToken: string | null
  tokenExpiresAt: string | null
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
  _count?: { apiConfigs: number }
}

type ApiConfig = {
  id: string
  code: string
  name: string
  targetUrl: string
  method: string
  graphqlQuery: string | null
  providerId: string | null
  status: 'ACTIVE' | 'INACTIVE'
  provider?: Provider | null
  createdAt: string
}

type ToastState = {
  message: string
  type: 'success' | 'error' | 'info'
} | null

type ConfirmState = {
  open: boolean
  title: string
  message: string
  confirmText?: string
  danger?: boolean
  onConfirm: () => void
}

export default function ApiConfigsPage() {
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState<'configs' | 'providers' | 'settings'>('configs')
  const [refreshInterval, setRefreshInterval] = useState<string>('3600000')

  useEffect(() => {
    setMounted(true)
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('dashboard_refresh_interval')
      if (saved) setRefreshInterval(saved)
    }
  }, [])

  const [providers, setProviders] = useState<Provider[]>([])
  const [configs, setConfigs] = useState<ApiConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearchQuery = useDebounce(searchQuery, 300)

  // Custom UI Notifications
  const [toast, setToast] = useState<ToastState>(null)
  const [confirmModal, setConfirmModal] = useState<ConfirmState>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  })

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // Modals state
  const [providerModalOpen, setProviderModalOpen] = useState(false)
  const [editingProvider, setEditingProvider] = useState<Provider | null>(null)
  const [providerForm, setProviderForm] = useState({
    name: '',
    loginUrl: '',
    authPayloadJson: '{\n  "email": "user_fhisip@ut.ac.id",\n  "password": "your_password"\n}',
    tokenResponseKey: 'token',
    contentType: 'application/x-www-form-urlencoded',
    graphqlQuery: '',
    headerName: 'Authorization',
    headerPrefix: 'Bearer ',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  })

  const [configModalOpen, setConfigModalOpen] = useState(false)
  const [editingConfig, setEditingConfig] = useState<ApiConfig | null>(null)
  const [configForm, setConfigForm] = useState({
    code: '',
    name: '',
    targetUrl: '',
    method: 'POST',
    graphqlQuery: '',
    providerId: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  })

  // Test modal state
  const [testModalOpen, setTestModalOpen] = useState(false)
  const [testTitle, setTestTitle] = useState('')
  const [testedProvider, setTestedProvider] = useState<Provider | null>(null)
  const [testedConfig, setTestedConfig] = useState<ApiConfig | null>(null)
  const [testVariables, setTestVariables] = useState<string>('{\n}')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<any>(null)

  // Tuton Sync Modal state (Directly on API Configs Page)
  const [tutonModalOpen, setTutonModalOpen] = useState(false)
  const [tutonProvider, setTutonProvider] = useState<Provider | null>(null)
  const [tutonUsername, setTutonUsername] = useState('')
  const [tutonPassword, setTutonPassword] = useState('')
  const [tutonMasa, setTutonMasa] = useState('20261')
  const [syncingTuton, setSyncingTuton] = useState(false)
  const [tutonResult, setTutonResult] = useState<{ success: boolean; message: string } | null>(null)

  const openTutonSyncModal = (provider: Provider) => {
    setTutonProvider(provider)
    setTutonResult(null)
    try {
      const parsed = JSON.parse(provider.authPayloadJson)
      setTutonUsername(parsed.username || parsed.email || '')
      setTutonPassword(parsed.password || '')
    } catch {
      setTutonUsername('')
      setTutonPassword('')
    }
    setTutonModalOpen(true)
  }

  const handleExecuteTutonSync = async () => {
    setSyncingTuton(true)
    setTutonResult(null)
    try {
      const res = await fetch('/api/kebutuhan-kelas/sync-tuton', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: tutonProvider?.id,
          username: tutonUsername,
          password: tutonPassword,
          masa: tutonMasa,
        }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setTutonResult({
          success: true,
          message: json.message || `Sinkronisasi berhasil. ${json.updatedCount} data peserta Tuton telah diperbarui.`,
        })
        loadData()
      } else {
        setTutonResult({
          success: false,
          message: json.error || 'Gagal melakukan sinkronisasi data peserta Tuton.',
        })
      }
    } catch (e: any) {
      setTutonResult({
        success: false,
        message: 'Gagal melakukan sinkronisasi data akibat kendala jaringan.',
      })
    } finally {
      setSyncingTuton(false)
    }
  }

  // Pagination states
  const [provPage, setProvPage] = useState(1)
  const [provPageSize, setProvPageSize] = useState(10)
  const [provTotal, setProvTotal] = useState(0)

  const [confPage, setConfPage] = useState(1)
  const [confPageSize, setConfPageSize] = useState(10)
  const [confTotal, setConfTotal] = useState(0)

  const loadData = async () => {
    setLoading(true)
    const pParams = new URLSearchParams({
      page: String(provPage),
      limit: String(provPageSize),
      search: debouncedSearchQuery,
    })
    const cParams = new URLSearchParams({
      page: String(confPage),
      limit: String(confPageSize),
      search: debouncedSearchQuery,
    })
    const [resP, resC] = await Promise.all([
      fetch(`/api/auth-providers?${pParams.toString()}`, { cache: 'no-store' }),
      fetch(`/api/api-configs?${cParams.toString()}`, { cache: 'no-store' }),
    ])
    if (resP.ok) {
      const jsonP = await resP.json()
      setProviders(Array.isArray(jsonP) ? jsonP : jsonP.items || [])
      setProvTotal(Array.isArray(jsonP) ? jsonP.length : jsonP.total ?? 0)
    }
    if (resC.ok) {
      const jsonC = await resC.json()
      setConfigs(Array.isArray(jsonC) ? jsonC : jsonC.items || [])
      setConfTotal(Array.isArray(jsonC) ? jsonC.length : jsonC.total ?? 0)
    }
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [provPage, provPageSize, confPage, confPageSize, debouncedSearchQuery])

  // Provider CRUD Handlers
  const openCreateProvider = () => {
    setEditingProvider(null)
    setProviderForm({
      name: '',
      loginUrl: 'https://api-mahasiswa-srs.ut.ac.id/api-srs-mahasiswa/v1/auth',
      authPayloadJson: '{\n  "email": "api-fhisip@ut.ac.id",\n  "password": "your_password"\n}',
      tokenResponseKey: 'token',
      contentType: 'application/x-www-form-urlencoded',
      graphqlQuery: '',
      headerName: 'Authorization',
      headerPrefix: 'Bearer ',
      status: 'ACTIVE',
    })
    setProviderModalOpen(true)
  }

  const openEditProvider = (p: Provider) => {
    setEditingProvider(p)
    setProviderForm({
      name: p.name,
      loginUrl: p.loginUrl,
      authPayloadJson: p.authPayloadJson,
      tokenResponseKey: p.tokenResponseKey,
      contentType: p.contentType || 'application/x-www-form-urlencoded',
      graphqlQuery: p.graphqlQuery || '',
      headerName: p.headerName,
      headerPrefix: p.headerPrefix,
      status: p.status,
    })
    setProviderModalOpen(true)
  }

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault()
    const url = editingProvider ? `/api/auth-providers/${editingProvider.id}` : '/api/auth-providers'
    const method = editingProvider ? 'PUT' : 'POST'

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(providerForm),
    })

    if (res.ok) {
      setProviderModalOpen(false)
      showToast(
        editingProvider ? 'Akun penyedia API berhasil diperbarui' : 'Akun penyedia API berhasil ditambahkan',
        'success'
      )
      loadData()
    } else {
      const err = await res.json()
      showToast(err.error || 'Gagal menyimpan penyedia API', 'error')
    }
  }

  const handleDeleteProvider = (id: string, name: string) => {
    setConfirmModal({
      open: true,
      title: 'Hapus Akun Penyedia API',
      message: `Apakah Anda yakin ingin menghapus akun penyedia "${name}"?`,
      confirmText: 'Ya, Hapus Akun',
      danger: true,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, open: false }))
        const res = await fetch(`/api/auth-providers/${id}`, { method: 'DELETE' })
        if (res.ok) {
          showToast('Akun penyedia API berhasil dihapus', 'success')
          loadData()
        } else {
          showToast('Gagal menghapus penyedia API', 'error')
        }
      },
    })
  }

  const handleTestLogin = async (provider: Provider) => {
    setTestTitle(`Uji Login Ke Penyedia: ${provider.name}`)
    setTestedProvider(provider)
    setTestedConfig(null)
    setTestModalOpen(true)
    setTesting(true)
    setTestResult(null)

    const res = await fetch(`/api/auth-providers/${provider.id}/test-login`, { method: 'POST' })
    const json = await res.json()
    setTestResult(json)
    setTesting(false)
    loadData()
  }

  // Config CRUD Handlers
  const openCreateConfig = () => {
    setEditingConfig(null)
    setConfigForm({
      code: '',
      name: '',
      targetUrl: 'https://api.ut.ac.id/graphql',
      method: 'POST',
      graphqlQuery: '',
      providerId: providers[0]?.id || '',
      status: 'ACTIVE',
    })
    setConfigModalOpen(true)
  }

  const openEditConfig = (c: ApiConfig) => {
    setEditingConfig(c)
    setConfigForm({
      code: c.code,
      name: c.name,
      targetUrl: c.targetUrl,
      method: c.method,
      graphqlQuery: c.graphqlQuery || '',
      providerId: c.providerId || '',
      status: c.status,
    })
    setConfigModalOpen(true)
  }

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    const url = editingConfig ? `/api/api-configs/${editingConfig.id}` : '/api/api-configs'
    const method = editingConfig ? 'PUT' : 'POST'

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(configForm),
    })

    if (res.ok) {
      setConfigModalOpen(false)
      showToast(
        editingConfig ? 'Konfigurasi API berhasil diperbarui' : 'Konfigurasi API berhasil ditambahkan',
        'success'
      )
      loadData()
    } else {
      const err = await res.json()
      showToast(err.error || 'Gagal menyimpan konfigurasi API', 'error')
    }
  }

  const handleDeleteConfig = (id: string, name: string) => {
    setConfirmModal({
      open: true,
      title: 'Hapus Link API Data',
      message: `Apakah Anda yakin ingin menghapus konfigurasi API "${name}"?`,
      confirmText: 'Ya, Hapus API',
      danger: true,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, open: false }))
        const res = await fetch(`/api/api-configs/${id}`, { method: 'DELETE' })
        if (res.ok) {
          showToast('Konfigurasi API berhasil dihapus', 'success')
          loadData()
        } else {
          showToast('Gagal menghapus konfigurasi API', 'error')
        }
      },
    })
  }

  const executeProxyTest = async (config: ApiConfig, customVarsStr?: string) => {
    setTesting(true)
    setTestResult(null)

    let parsedVars = {}
    try {
      parsedVars = JSON.parse(customVarsStr ?? testVariables)
    } catch {
      parsedVars = {}
    }

    const res = await fetch(`/api/proxy/${config.code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables: parsedVars }),
    })
    const json = await res.json()
    setTestResult(json)
    setTesting(false)
  }

  const handleTestProxy = async (config: ApiConfig) => {
    setTestTitle(`Uji Tarik Data (Proxy): ${config.name} [${config.code}]`)
    setTestedProvider(config.provider || null)
    setTestedConfig(config)

    // Automatically parse all GraphQL variables ($var1: Type) from query with proper data types
    let defaultVarsStr = '{\n}'
    if (config.graphqlQuery) {
      const typeMatches = [...config.graphqlQuery.matchAll(/\$([a-zA-Z0-9_]+)\s*:\s*([a-zA-Z0-9_!]+)/g)]
      if (typeMatches.length > 0) {
        const varsObj: Record<string, any> = {}
        for (const [, name, rawType] of typeMatches) {
          const type = rawType.replace('!', '')
          if (name === 'skip') {
            varsObj[name] = 0
          } else if (name === 'sort') {
            varsObj[name] = 'ASC'
          } else if (name === 'tahap') {
            varsObj[name] = 1
          } else if (name === 'search') {
            varsObj[name] = 'a'
          } else if (type === 'Int' || type === 'Float' || name.startsWith('id') || name.endsWith('Id') || name.includes('ProgramStudi')) {
            varsObj[name] = name.includes('ProgramStudi') ? 311 : 10
          } else if (type === 'Boolean') {
            varsObj[name] = true
          } else if (name === 'nim') {
            varsObj[name] = '012345678'
          } else if (name === 'tanggal_sk' || name.includes('tanggal')) {
            varsObj[name] = '2024-01-01T00:00:00Z'
          } else if (name === 'masa') {
            varsObj[name] = '20261'
          } else {
            varsObj[name] = ''
          }
        }
        defaultVarsStr = JSON.stringify(varsObj, null, 2)
      } else {
        const varMatches = [...config.graphqlQuery.matchAll(/\$([a-zA-Z0-9_]+)/g)]
        if (varMatches.length > 0) {
          const varsObj: Record<string, any> = {}
          const varNames = [...new Set(varMatches.map((m) => m[1]))]
          for (const name of varNames) {
            if (name === 'skip') varsObj[name] = 0
            else if (name === 'sort') varsObj[name] = 'ASC'
            else if (name === 'tahap') varsObj[name] = 1
            else if (name === 'search') varsObj[name] = 'a'
            else if (name.includes('ProgramStudi') || name === 'limit' || name === 'page') varsObj[name] = name.includes('ProgramStudi') ? 311 : 10
            else if (name === 'nim') varsObj[name] = '012345678'
            else if (name === 'tanggal_sk' || name.includes('tanggal')) varsObj[name] = '2024-01-01T00:00:00Z'
            else if (name === 'masa') varsObj[name] = '20261'
            else varsObj[name] = ''
          }
          defaultVarsStr = JSON.stringify(varsObj, null, 2)
        }
      }
    } else {
      if (config.code.includes('TRANSKIP') || config.code.includes('TRANSKRIP') || config.name.includes('transkrip') || config.name.includes('transkip')) {
        defaultVarsStr = JSON.stringify({ nim: '058055786', type: 'rpl' }, null, 2)
      } else if (config.code.includes('BILLING_DETAIL') || config.name.includes('billing-detail')) {
        defaultVarsStr = JSON.stringify({ noBilling: '20252043301851050021' }, null, 2)
      } else if (config.code.includes('BILLING_NIM') || config.name.includes('billing-nim') || config.code === 'D8P4LXB_AG3') {
        defaultVarsStr = JSON.stringify({ nim: '052109953' }, null, 2)
      } else if (config.code.includes('YUDISIUM_NIM') || config.name.includes('yudisium-nim') || config.code === 'A_PMU_TWDU_MM') {
        defaultVarsStr = JSON.stringify({ nim: '001446966' }, null, 2)
      } else if (config.code.includes('SEMESTER') || config.name.includes('semester') || config.code === 'XFC_G2GUNK8') {
        defaultVarsStr = JSON.stringify({ nim: '052109953' }, null, 2)
      } else if (config.code.includes('SEMENTARA') || config.name.includes('sementara') || config.code === 'VF_C9HEOPI6') {
        defaultVarsStr = JSON.stringify({ kodeFakultas: 3, limit: 50, page: 0 }, null, 2)
      } else if (config.code.includes('BILLING') || config.name.includes('billing')) {
        defaultVarsStr = JSON.stringify({ masa: '20261', limit: 100, page: 1 }, null, 2)
      } else if (config.code.includes('MATKUL') || config.code.includes('MATAKULIAH') || config.name.includes('matkul') || config.name.includes('matakuliah')) {
        defaultVarsStr = JSON.stringify({ kodeFakultas: 3, limit: 100, page: 1 }, null, 2)
      } else {
        defaultVarsStr = JSON.stringify({ kodeFakultas: 3, limit: 50, page: 1 }, null, 2)
      }
    }

    setTestVariables(defaultVarsStr)
    setTestModalOpen(true)
    await executeProxyTest(config, defaultVarsStr)
  }


  const filteredProviders = providers
  const filteredConfigs = configs

  const sortedProviders = [...providers].sort((a, b) => {
    if (a.name.toLowerCase().includes('registrasi')) return 1
    if (b.name.toLowerCase().includes('registrasi')) return -1
    return 0
  })

  const paginatedProviders = sortedProviders
  const paginatedConfigs = configs

  return (
    <div className="space-y-6 max-w-7xl mx-auto relative">
      {/* Floating Modern Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 animate-in fade-in slide-in-from-top-4 duration-300">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md text-xs font-semibold ${
              toast.type === 'success'
                ? 'bg-slate-900/95 text-emerald-400 border-emerald-500/30'
                : toast.type === 'error'
                ? 'bg-slate-900/95 text-rose-400 border-rose-500/30'
                : 'bg-slate-900/95 text-sky-400 border-sky-500/30'
            }`}
          >
            {toast.type === 'success' && <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 stroke-[2.5]" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-sky-400 stroke-[2.5]" />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <PageBanner
        title="Pengaturan Layanan &amp; Koneksi Data"
        description="Kelola koneksi layanan data akademik dan penyedia autentikasi eksternal FHISIP Universitas Terbuka."
      />

      {/* Search & Tabs Header */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-slate-200 pb-1">
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setActiveTab('configs'); setConfPage(1); }}
            className={`flex items-center gap-2 px-4 py-3 font-semibold text-sm border-b-2 transition ${
              activeTab === 'configs'
                ? 'border-ut-navy text-ut-navy'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Link2 className="w-4 h-4" />
            <span>Daftar Link API Data ({filteredConfigs.length})</span>
          </button>
          <button
            onClick={() => { setActiveTab('providers'); setProvPage(1); }}
            className={`flex items-center gap-2 px-4 py-3 font-semibold text-sm border-b-2 transition ${
              activeTab === 'providers'
                ? 'border-ut-navy text-ut-navy'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Akun Login Penyedia ({filteredProviders.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`flex items-center gap-2 px-4 py-3 font-semibold text-sm border-b-2 transition ${
              activeTab === 'settings'
                ? 'border-ut-navy text-ut-navy'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Pengaturan Refresh API</span>
          </button>
        </div>

        {/* Table Search Input Bar & Refresh */}
        <div className="flex items-center gap-2 mb-2 sm:mb-0 max-w-sm w-full">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={activeTab === 'configs' ? 'Cari nama API, kode, URL...' : 'Cari nama penyedia, URL...'}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setConfPage(1)
                setProvPage(1)
              }}
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy transition shadow-xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ✕
              </button>
            )}
          </div>
          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition shrink-0"
            title="Muat ulang"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PROVIDERS */}
      {activeTab === 'providers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Sistem akan login otomatis ke URL penyedia di bawah ini dan menyimpan token secara aman.
            </p>
            <button onClick={openCreateProvider} className="btn-primary">
              <Plus className="w-4 h-4 text-amber-400 stroke-[2.5]" />
              <span>Tambah Akun Penyedia</span>
            </button>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="px-5 py-3 font-medium">Nama Penyedia</th>
                    <th className="px-5 py-3 font-medium">URL Login</th>
                    <th className="px-5 py-3 font-medium">Content-Type</th>
                    <th className="px-5 py-3 font-medium">Field Token</th>
                    <th className="px-5 py-3 font-medium">Status Token</th>
                    <th className="px-5 py-3 font-medium">Uji Login</th>
                    <th className="px-5 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={7} className="px-5 py-6 text-center text-slate-400">
                        Memuat data penyedia API...
                      </td>
                    </tr>
                  )}
                  {!loading && providers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-6 text-center text-slate-400">
                        Belum ada akun login penyedia API eksternal yang dikonfigurasi.
                      </td>
                    </tr>
                  )}
                  {paginatedProviders.map((p) => {
                    const isTokenActive =
                      p.cachedToken && p.tokenExpiresAt && new Date(p.tokenExpiresAt) > new Date()
                    return (
                      <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                        <td className="px-5 py-3 font-medium text-slate-800">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-ut-blue shrink-0" />
                            <span>{p.name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 max-w-xs truncate" title={p.loginUrl}>
                          {p.loginUrl}
                        </td>
                        <td className="px-5 py-3 font-mono text-[11px] text-slate-600">
                          {p.contentType?.includes('form-urlencoded') ? 'x-www-form-urlencoded' : 'application/json'}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-600">{p.tokenResponseKey}</td>
                        <td className="px-5 py-3">
                          {isTokenActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Token Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="w-3.5 h-3.5" /> Belum / Expired
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <button
                            onClick={() => handleTestLogin(p)}
                            className="btn-secondary py-1 px-2.5 text-xs inline-flex items-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600" />
                            <span>Tes Login</span>
                          </button>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => openEditProvider(p)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                              title="Edit Provider"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteProvider(p.id, p.name)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                              title="Hapus Provider"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {!loading && (
              <Pagination
                currentPage={provPage}
                totalItems={provTotal}
                pageSize={provPageSize}
                onPageChange={setProvPage}
                onPageSizeChange={(s) => {
                  setProvPageSize(s)
                  setProvPage(1)
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 1: API CONFIGS */}
      {activeTab === 'configs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Daftar link data eksternal / GraphQL yang otomatis menyuntikkan token dari Akun Penyedia.
            </p>
            <button onClick={openCreateConfig} className="btn-primary">
              <Plus className="w-4 h-4 text-amber-400 stroke-[2.5]" />
              <span>Tambah Link API Data</span>
            </button>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="px-5 py-3 font-medium">Kode Proxy</th>
                    <th className="px-5 py-3 font-medium">Nama API Data</th>
                    <th className="px-5 py-3 font-medium">Target URL</th>
                    <th className="px-5 py-3 font-medium">Penyedia Login</th>
                    <th className="px-5 py-3 font-medium">Uji Data</th>
                    <th className="px-5 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={6} className="px-5 py-6 text-center text-slate-400">
                        Memuat daftar API data...
                      </td>
                    </tr>
                  )}
                  {!loading && filteredConfigs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-6 text-center text-slate-400">
                        {searchQuery ? 'Tidak ada API data yang cocok dengan kata pencarian.' : 'Belum ada tautan link API data eksternal.'}
                      </td>
                    </tr>
                  )}
                  {paginatedConfigs.map((c) => (
                    <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                      <td className="px-5 py-3">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-ut-navy/10 text-ut-navy border border-ut-navy/20">
                          {c.code}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800">{c.name}</td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 max-w-xs truncate" title={c.targetUrl}>
                        {c.targetUrl}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">
                        {c.provider ? (
                          <span className="font-semibold text-slate-700">{c.provider.name}</span>
                        ) : (
                          <span className="text-slate-400 italic">Tanpa Auth</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <button
                          onClick={() => handleTestProxy(c)}
                          className="btn-secondary py-1 px-2.5 text-xs inline-flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5 text-blue-600 fill-blue-600" />
                          <span>Uji Proxy</span>
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openEditConfig(c)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                            title="Edit API Config"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteConfig(c.id, c.name)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                            title="Hapus API Config"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!loading && (
              <Pagination
                currentPage={confPage}
                totalItems={confTotal}
                pageSize={confPageSize}
                onPageChange={setConfPage}
                onPageSizeChange={(s) => {
                  setConfPageSize(s)
                  setConfPage(1)
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SETTINGS AUTO REFRESH */}
      {activeTab === 'settings' && (
        <div className="card p-6 max-w-3xl space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Clock className="w-5 h-5 text-ut-blue" />
              Pengaturan Interval Auto-Refresh API Dashboard
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Pilih interval waktu seberapa sering data statistik pada Dashboard diperbarui secara otomatis.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Pilihan Interval Waktu:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: '15 Menit', value: '900000', desc: 'Sangat Cepat' },
                { label: '30 Menit', value: '1800000', desc: 'Cepat' },
                { label: '1 Jam (Default)', value: '3600000', desc: 'Rekomendasi' },
                { label: '2 Jam', value: '7200000', desc: 'Standar' },
                { label: '6 Jam', value: '21600000', desc: 'Hemat Resource' },
                { label: 'Manual (Matikan)', value: '0', desc: 'Tanpa Auto Refresh' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setRefreshInterval(opt.value)
                    if (typeof window !== 'undefined') {
                      localStorage.setItem('dashboard_refresh_interval', opt.value)
                    }
                    showToast(`Waktu auto-refresh API Dashboard diubah ke: ${opt.label}`, 'success')
                  }}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between ${
                    refreshInterval === opt.value
                      ? 'border-ut-navy bg-ut-navy/5 text-ut-navy font-bold ring-2 ring-ut-navy/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-sm font-extrabold">{opt.label}</span>
                    {refreshInterval === opt.value && <Check className="w-4 h-4 text-ut-navy stroke-[3]" />}
                  </div>
                  <span className="text-[11px] text-slate-500 mt-2 font-normal">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}      {/* MODERN CONFIRMATION MODAL */}
      {mounted && confirmModal.open && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-slate-100 animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] overflow-y-auto my-auto">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  confirmModal.danger ? 'bg-rose-100 text-rose-600' : 'bg-ut-navy/10 text-ut-navy'
                }`}
              >
                {confirmModal.danger ? <AlertCircle className="w-5 h-5" /> : <HelpCircle className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">{confirmModal.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{confirmModal.message}</p>
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t">
              <button
                type="button"
                onClick={() => setConfirmModal((prev) => ({ ...prev, open: false }))}
                className="btn-secondary text-xs py-2 px-4"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className={`btn-primary text-xs py-2 px-4 ${
                  confirmModal.danger ? 'bg-rose-600 hover:bg-rose-700 text-white' : ''
                }`}
              >
                {confirmModal.confirmText || 'Konfirmasi'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: PROVIDER FORM */}
      {mounted && providerModalOpen && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-100 animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingProvider ? 'Edit Akun Login Penyedia' : 'Tambah Akun Login Penyedia API'}
              </h3>
              <button onClick={() => setProviderModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold text-lg">
                ✕
              </button>
            </div>

            {!editingProvider && (
              <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Preset Cepat:</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setProviderForm({
                        name: 'Registrasi UT (Tuton)',
                        loginUrl: 'https://registrasi.ut.ac.id/login',
                        authPayloadJson: '{\n  "username": "user_registrasi@ut.ac.id",\n  "password": "your_password"\n}',
                        tokenResponseKey: 'ci_session',
                        contentType: 'application/x-www-form-urlencoded',
                        graphqlQuery: '',
                        headerName: 'Cookie',
                        headerPrefix: '',
                        status: 'ACTIVE',
                      })
                    }
                    className="px-2.5 py-1 text-xs bg-white hover:bg-ut-navy hover:text-white text-slate-700 font-semibold rounded-xl border border-slate-200 transition shadow-2xs"
                  >
                    ⚡ Registrasi UT (daftarmtkmhs)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setProviderForm({
                        name: 'FHISIP SRS UT',
                        loginUrl: 'https://api-mahasiswa-srs.ut.ac.id/api-srs-mahasiswa/v1/auth',
                        authPayloadJson: '{\n  "email": "api-fhisip@ut.ac.id",\n  "password": "UT03tf4C!!rf"\n}',
                        tokenResponseKey: 'token',
                        contentType: 'application/x-www-form-urlencoded',
                        graphqlQuery: '',
                        headerName: 'Authorization',
                        headerPrefix: 'Bearer ',
                        status: 'ACTIVE',
                      })
                    }
                    className="px-2.5 py-1 text-xs bg-white hover:bg-ut-navy hover:text-white text-slate-700 font-semibold rounded-xl border border-slate-200 transition shadow-2xs"
                  >
                    ⚡ FHISIP SRS API
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveProvider} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Penyedia API</label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Server GraphQL UT Utama"
                  value={providerForm.name}
                  onChange={(e) => setProviderForm({ ...providerForm, name: e.target.value })}
                  className="input text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">URL Endpoint Login</label>
                <input
                  type="url"
                  required
                  placeholder="https://api-ut.ac.id/v1/auth/login"
                  value={providerForm.loginUrl}
                  onChange={(e) => setProviderForm({ ...providerForm, loginUrl: e.target.value })}
                  className="input text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payload Login (JSON Kredensial)</label>
                <textarea
                  rows={4}
                  required
                  value={providerForm.authPayloadJson}
                  onChange={(e) => setProviderForm({ ...providerForm, authPayloadJson: e.target.value })}
                  className="input text-xs font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Format JSON kredensial login (username/password atau email/password).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kueri GraphQL Mutation Login (Opsional)</label>
                <textarea
                  rows={3}
                  placeholder="mutation loginUser($user: LoginPayload!) {\n  loginUser(user: $user)\n}"
                  value={providerForm.graphqlQuery}
                  onChange={(e) => setProviderForm({ ...providerForm, graphqlQuery: e.target.value })}
                  className="input text-xs font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Isi jika endpoint login menggunakan GraphQL Mutation (seperti server api-srs.ut.ac.id).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Field Respon Token</label>
                  <input
                    type="text"
                    required
                    placeholder="token"
                    value={providerForm.tokenResponseKey}
                    onChange={(e) => setProviderForm({ ...providerForm, tokenResponseKey: e.target.value })}
                    className="input text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Content-Type Request Login</label>
                  <select
                    value={providerForm.contentType}
                    onChange={(e) => setProviderForm({ ...providerForm, contentType: e.target.value })}
                    className="input text-xs font-mono"
                  >
                    <option value="application/x-www-form-urlencoded">application/x-www-form-urlencoded</option>
                    <option value="application/json">application/json</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Header Authorization</label>
                  <input
                    type="text"
                    required
                    placeholder="Authorization"
                    value={providerForm.headerName}
                    onChange={(e) => setProviderForm({ ...providerForm, headerName: e.target.value })}
                    className="input text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Prefix Header Token</label>
                  <input
                    type="text"
                    placeholder="Bearer "
                    value={providerForm.headerPrefix}
                    onChange={(e) => setProviderForm({ ...providerForm, headerPrefix: e.target.value })}
                    className="input text-xs font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setProviderModalOpen(false)} className="btn-secondary text-xs py-2">
                  Batal
                </button>
                <button type="submit" className="btn-primary text-xs py-2">
                  Simpan Akun Penyedia
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: API CONFIG FORM */}
      {mounted && configModalOpen && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4 border border-slate-100 animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingConfig ? 'Edit Link API Data' : 'Tambah Link API Data / GraphQL'}
              </h3>
              <button onClick={() => setConfigModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold text-lg">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Unik Proxy</label>
                  <input
                    type="text"
                    required
                    disabled={!!editingConfig}
                    placeholder="MISAL: VALIDASI_DP"
                    value={configForm.code}
                    onChange={(e) => setConfigForm({ ...configForm, code: e.target.value.toUpperCase() })}
                    className="input text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Integrasi API</label>
                  <input
                    type="text"
                    required
                    placeholder="Validasi Data Pribadi Mahasiswa"
                    value={configForm.name}
                    onChange={(e) => setConfigForm({ ...configForm, name: e.target.value })}
                    className="input text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Endpoint URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://api.ut.ac.id/graphql"
                  value={configForm.targetUrl}
                  onChange={(e) => setConfigForm({ ...configForm, targetUrl: e.target.value })}
                  className="input text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Akun Login Penyedia</label>
                <select
                  value={configForm.providerId}
                  onChange={(e) => setConfigForm({ ...configForm, providerId: e.target.value })}
                  className="input text-xs"
                >
                  <option value="">-- Tanpa Auth (Publik) --</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.loginUrl})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kueri GraphQL (Opsional)</label>
                <textarea
                  rows={5}
                  placeholder={`query getDataPribadiValid($limit: Int) {\n  getDataPribadiValid(limit: $limit) {\n    data { id namaMahasiswa }\n  }\n}`}
                  value={configForm.graphqlQuery}
                  onChange={(e) => setConfigForm({ ...configForm, graphqlQuery: e.target.value })}
                  className="input text-xs font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Catatan: Nilai parameter (seperti <code className="bg-slate-100 text-slate-700 px-1 rounded">nim</code> atau <code className="bg-slate-100 text-slate-700 px-1 rounded">type</code>) diisi & diuji secara fleksibel di dalam kotak parameter JSON saat Anda mengeklik tombol <span className="font-semibold text-slate-600">Uji Proxy (▶️)</span>.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setConfigModalOpen(false)} className="btn-secondary text-xs py-2">
                  Batal
                </button>
                <button type="submit" className="btn-primary text-xs py-2">
                  Simpan Link API Data
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: TEST RESULTS */}
      {mounted && testModalOpen && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 border border-slate-100 animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Code2 className="w-4 h-4 text-ut-blue" />
                <span>{testTitle}</span>
              </h3>
              <button onClick={() => setTestModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold text-lg">
                ✕
              </button>
            </div>

            {testing && (
              <div className="py-12 text-center space-y-3">
                <RefreshCw className="w-8 h-8 text-ut-navy animate-spin mx-auto" />
                <p className="text-xs font-semibold text-slate-600">Menghubungkan ke server penyedia API...</p>
              </div>
            )}

            {!testing && testResult && (
              <div className="space-y-3 text-xs">
                {testedConfig && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Code2 className="w-4 h-4 text-ut-navy" />
                        <span>
                          {testedConfig.graphqlQuery
                            ? 'Variabel Parameter GraphQL (JSON):'
                            : 'Parameter Request / Query Params (JSON):'}
                        </span>
                      </label>
                      <button
                        onClick={() => testedConfig && executeProxyTest(testedConfig)}
                        className="btn-primary py-1 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white shadow-xs"
                      >
                        <Play className="w-3 h-3 text-amber-400 fill-amber-400" />
                        <span>Jalankan Ulang Tes</span>
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={testVariables}
                      onChange={(e) => setTestVariables(e.target.value)}
                      className="input font-mono text-xs bg-white"
                      placeholder={`{\n  "nim": "058055786",\n  "type": "rpl"\n}`}
                    />
                    <p className="text-[11px] text-slate-400">
                      Ubah nilai parameter di atas lalu klik <span className="font-semibold text-slate-700">Jalankan Ulang Tes</span> untuk menguji data secara langsung.
                    </p>
                  </div>
                )}

                {testResult.success !== false ? (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="font-bold">Otentikasi & Proxy Panggilan API Berhasil!</p>
                      {testResult.expiresAt && (
                        <p className="text-[11px] opacity-80 mt-0.5">
                          Token aktif hingga: {new Date(testResult.expiresAt).toLocaleString('id-ID')}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-sm">Gagal Menghubungkan Ke Server Penyedia</p>
                        <p className="text-xs font-mono text-rose-700 mt-1">{testResult.error}</p>
                      </div>
                    </div>

                    {testedProvider?.loginUrl.includes('api-provider.ac.id') && (
                      <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 text-xs flex items-start gap-2">
                        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-amber-800">Petunjuk Konfigurasi URL Login:</p>
                          <p className="mt-0.5 leading-relaxed text-[11px] text-amber-900">
                            URL Login saat ini masih URL contoh (<code className="bg-white/80 px-1 py-0.5 rounded font-mono">api-provider.ac.id</code>).
                            Silakan klik tab **Akun Login Penyedia** → pilih tombol **Edit** pada akun penyedia, lalu masukkan **URL Endpoint Login & Kredensial akun UT** yang sebenarnya.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {testResult.errors && Array.isArray(testResult.errors) && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-amber-800">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Catatan Penanganan Server Target (GraphQL):</span>
                    </div>
                    {JSON.stringify(testResult.errors).includes('invalid signature') && (
                      <p className="text-[11px] text-amber-800 leading-relaxed pl-6">
                        Pesan <code className="bg-amber-100 px-1 rounded font-mono">invalid signature</code> menandakan bahwa target URL GraphQL (<code className="bg-amber-100 px-1 rounded font-mono">{testedConfig?.targetUrl}</code>) memerlukan token yang diterbitkan oleh server penyedia yang sama, atau menggunakan secret key JWT yang berbeda dari akun penyedia yang dipilih saat ini.
                      </p>
                    )}
                    {JSON.stringify(testResult.errors).includes('Silahkan login') && (
                      <p className="text-[11px] text-amber-800 leading-relaxed pl-6">
                        Server target memerlukan token otentikasi. Silakan pastikan Anda memilih **Akun Login Penyedia** yang sesuai pada link API ini.
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hasil Respon Server (JSON):</label>
                  <pre className="bg-slate-900 text-emerald-400 p-4 rounded-2xl font-mono text-[11px] max-h-72 overflow-auto whitespace-pre-wrap">
                    {JSON.stringify(testResult, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t">
              <button onClick={() => setTestModalOpen(false)} className="btn-secondary text-xs py-2 px-4">
                Tutup
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL SINKRONISASI TUTON DENGAN PENGATURAN KREDENSIAL */}
      {mounted && tutonModalOpen && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-100 animate-in fade-in zoom-in-95 duration-200 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-ut-navy/10 text-ut-navy flex items-center justify-center font-bold">
                  <RefreshCw className={`w-5 h-5 text-ut-navy ${syncingTuton ? 'animate-spin' : ''}`} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Sinkronisasi Data Peserta Tuton</h3>
                  <p className="text-xs text-slate-500">Penyedia: {tutonProvider?.name || 'Portal Registrasi UT'}</p>
                </div>
              </div>
              <button
                onClick={() => setTutonModalOpen(false)}
                disabled={syncingTuton}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 disabled:opacity-40"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <p className="text-slate-600 bg-slate-50 p-3 rounded-2xl border border-slate-200 leading-relaxed">
                Sinkronisasi ini akan terhubung ke peladen penyedia untuk mengunduh total peserta Tuton per mata kuliah dan memperbarui statistik secara otomatis.
              </p>

              {/* Form Kredensial User & Password */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-ut-navy" />
                  Kredensial Akses Penyedia:
                </h4>
                
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Username / Email Registrasi:</label>
                  <input
                    type="text"
                    required
                    value={tutonUsername}
                    onChange={(e) => setTutonUsername(e.target.value)}
                    disabled={syncingTuton}
                    placeholder="user_registrasi@ut.ac.id"
                    className="input text-xs bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kata Sandi (Password):</label>
                  <input
                    type="password"
                    required
                    value={tutonPassword}
                    onChange={(e) => setTutonPassword(e.target.value)}
                    disabled={syncingTuton}
                    placeholder="••••••••••••"
                    className="input text-xs bg-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Masa Akademik:</label>
                  <select
                    value={tutonMasa}
                    onChange={(e) => setTutonMasa(e.target.value)}
                    disabled={syncingTuton}
                    className="input text-xs bg-white font-bold text-ut-navy"
                  >
                    <option value="20261">Masa 2026.1 (Ganjil)</option>
                    <option value="20262">Masa 2026.2 (Genap)</option>
                    <option value="20271">Masa 2027.1 (Ganjil)</option>
                  </select>
                </div>
              </div>

              {tutonResult && (
                <div
                  className={`p-3.5 rounded-2xl text-xs flex items-start gap-2.5 border ${
                    tutonResult.success
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {tutonResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{tutonResult.message}</span>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setTutonModalOpen(false)}
                disabled={syncingTuton}
                className="btn-secondary text-xs py-2 px-4 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteTutonSync}
                disabled={syncingTuton || !tutonUsername || !tutonPassword}
                className="btn-primary text-xs py-2.5 px-5 rounded-xl font-bold bg-ut-navy text-white hover:bg-ut-blue disabled:opacity-50 inline-flex items-center gap-2"
              >
                {syncingTuton ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Proses Sinkronisasi Tuton...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Mulai Sinkronisasi Tuton</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

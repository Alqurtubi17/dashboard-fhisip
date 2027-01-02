'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  BookX,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Eye,
  Calendar,
  Layers,
  Check,
  X,
  Loader2,
  RefreshCw,
  Info,
  CalendarClock,
  User,
  GraduationCap,
  Building2,
  ShieldCheck,
  ChevronRight,
  ArrowUpRight,
  LayoutGrid,
  Archive,
  FolderArchive,
  ArchiveRestore,
  RotateCcw,
  Trash2,
  FileText,
  Lock,
  ShieldAlert,
} from 'lucide-react'
import { Pagination } from '@/components/ui/pagination'
import { PageBanner } from '@/components/ui/page-banner'
import { SuratTemplateModal } from '@/components/pengguguran/surat-template-modal'
import { getSafeErrorMessage } from '@/lib/error-utils'
import {
  PRODI_OPTIONS,
  STATUS_MAP,
  formatWIBDate,
  formatWIBDateShort,
  getProdiNameByCode,
  cleanStudentName,
  formatAcademicStatus,
} from '@/lib/pengguguran-utils'
import { resolveProdiInfo } from '@/lib/prodi-codes'

type PengajuanItem = {
  id: string
  nomorPengajuan: string
  periodeId: string
  periode: { id: string; semester: string; tahunAkademik: string; nama: string }
  pengajuId: string
  pengaju: { id: string; name: string; email: string }
  nim: string
  namaMahasiswa: string
  prodiCode: string
  prodiName: string
  mataKuliahId: string
  mataKuliah: { id: string; kodeMatkul: string; namaMatkul: string; sks: number; kategori: 'INTI' | 'NON_INTI' }
  kodeMatkul: string
  namaMatkul: string
  sks: number
  kategoriMatkul: 'INTI' | 'NON_INTI'
  alasan: string
  status: string
  verifikatorProdiId?: string | null
  verifikatorProdiName?: string | null
  verifikasiProdiAt?: string | null
  catatanProdi?: string | null
  keputusanAkademikId?: string | null
  keputusanAkademikName?: string | null
  keputusanAkademikAt?: string | null
  catatanAkademik?: string | null
  isArchived?: boolean
  archivedAt?: string | null
  archivedById?: string | null
  archivedByName?: string | null
  signatureData?: string | null
  suratPermohonanUrl?: string | null
  suratPermohonanNama?: string | null
  utDaerahSurat?: string | null
  masaRegistrasiSurat?: string | null
  kotaSurat?: string | null
  lampiranUrl?: string | null
  lampiranNama?: string | null
  totalSksDitempuh?: number | null
  ipkSaatPengajuan?: string | null
  items?: any[]
  createdAt: string
  updatedAt: string
  riwayat?: any[]
}

type ProdiPolicyItem = {
  prodiCode: string
  prodiName: string
  minSks: number
  minIpk: number
  maxSemIpk: number
}

type PeriodeInfo = {
  id: string
  tahunAkademik: string
  semester: string
  nama: string
  isActive: boolean
  pengajuanStart: string
  pengajuanEnd: string
  verifikasiProdiStart: string
  verifikasiProdiEnd: string
  keputusanAkademikStart: string
  keputusanAkademikEnd: string
  pengumumanDate?: string | null
  keterangan?: string | null
  alasanPerpanjangan?: string | null
  timeline: {
    isPengajuanOpen: boolean
    isVerifikasiProdiOpen: boolean
    isKeputusanAkademikOpen: boolean
    currentStage: string
    daysRemainingPengajuan: number
    daysRemainingVerifikasi: number
    daysRemainingAkademik: number
  }
}

type MataKuliahItem = {
  id: string
  kodeMatkul: string
  namaMatkul: string
  sks: number
  prodiCode: string
  prodiName: string
  kategori: 'INTI' | 'NON_INTI'
  grade?: string
  masa?: string
  canDrop?: boolean
  kelompok?: string
  alreadyApplied?: boolean
}

const PENGGUGURAN_CACHE_TTL_MS = 2 * 60 * 1000
const pengguguranTabCache = new Map<
  string,
  {
    data: PengajuanItem[]
    total: number
    summary: any
    activePeriode: any
    currentUserRole: string
    userProdiCode: string | null
    ts: number
  }
>()

export default function PengguguranMataKuliahPage() {
  const [mounted, setMounted] = useState(false)
  const tabBarRef = useRef<HTMLDivElement>(null)

  // Navigation tabs: 'semua' | 'verifikasi-prodi' | 'keputusan-akademik' | 'arsip' | 'periode-master'
  const [activeTab, setActiveTab] = useState<'semua' | 'verifikasi-prodi' | 'keputusan-akademik' | 'arsip' | 'periode-master'>('semua')

  // Data states
  const [items, setItems] = useState<PengajuanItem[]>([])
  const [initialLoaded, setInitialLoaded] = useState(false)
  const [summary, setSummary] = useState({
    total: 0,
    menungguProdi: 0,
    disetujuiProdi: 0,
    disetujuiAkademik: 0,
    ditolak: 0,
    arsip: 0,
  })
  const [activePeriode, setActivePeriode] = useState<PeriodeInfo | null>(null)
  const [allPeriodes, setAllPeriodes] = useState<PeriodeInfo[]>([])
  const [currentUserRole, setCurrentUserRole] = useState<string>('')
  const [userProdiCode, setUserProdiCode] = useState<string | null>(null)

  // Filters & Pagination
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedProdi, setSelectedProdi] = useState('ALL')
  const [selectedStatus, setSelectedStatus] = useState('ALL')
  const [selectedPeriodeId, setSelectedPeriodeId] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const fetchAbortRef = useRef<AbortController | null>(null)
  const fetchSeqRef = useRef(0)

  // Toast Notification state
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3500)
  }

  // Modals state
  const [showDetailModal, setShowDetailModal] = useState(false)
  const [showSuratModal, setShowSuratModal] = useState(false)
  const [showActionModal, setShowActionModal] = useState(false)
  const [selectedItem, setSelectedItem] = useState<PengajuanItem | null>(null)
  const [actionType, setActionType] = useState<'PRODI' | 'AKADEMIK'>('PRODI')
  const [actionDecision, setActionDecision] = useState<'SETUJU' | 'TOLAK'>('SETUJU')
  const [actionNotes, setActionNotes] = useState('')
  const [actionSubmitting, setActionSubmitting] = useState(false)
  const [itemDecisions, setItemDecisions] = useState<Record<string, { keputusan: 'SETUJU' | 'TOLAK'; catatan: string }>>({})
  const [editingPeriodeId, setEditingPeriodeId] = useState<string | null>(null)
  const [deletePeriodeModal, setDeletePeriodeModal] = useState<{
    open: boolean
    period: PeriodeInfo | null
    submitting: boolean
  }>({ open: false, period: null, submitting: false })
  const [prodiPolicies, setProdiPolicies] = useState<ProdiPolicyItem[]>([])
  const [savingPolicyCode, setSavingPolicyCode] = useState<string | null>(null)

  // Extend Period Modal
  const [extendModal, setExtendModal] = useState<{
    open: boolean
    period: PeriodeInfo | null
    newEnd: string
    reason: string
    submitting: boolean
  }>({
    open: false,
    period: null,
    newEnd: '',
    reason: '',
    submitting: false,
  })

  // Selection state (Multi-select checkboxes)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  // Bulk Approve/Reject Modal state
  const [bulkActionModal, setBulkActionModal] = useState<{
    open: boolean
    type: 'PRODI' | 'AKADEMIK'
    decision: 'SETUJU' | 'TOLAK'
    ids: string[]
    notes: string
    submitting: boolean
  }>({
    open: false,
    type: 'PRODI',
    decision: 'SETUJU',
    ids: [],
    notes: '',
    submitting: false,
  })

  // Archive / Restore / Delete Modal state
  const [archiveModal, setArchiveModal] = useState<{
    open: boolean
    item: PengajuanItem | null
    isBatchAll: boolean
    selectedBatchIds?: string[]
    isRestore?: boolean
    isPermanentDelete?: boolean
    submitting: boolean
  }>({
    open: false,
    item: null,
    isBatchAll: false,
    selectedBatchIds: [],
    isRestore: false,
    isPermanentDelete: false,
    submitting: false,
  })

  // Form Pengajuan states
  const [mataKuliahList, setMataKuliahList] = useState<MataKuliahItem[]>([])
  const [courseSearch, setCourseSearch] = useState('')
  const [selectedCourses, setSelectedCourses] = useState<MataKuliahItem[]>([])
  const [formNim, setFormNim] = useState('')
  const [formNama, setFormNama] = useState('')
  const [formAlasan, setFormAlasan] = useState('')
  const [formSubmitting, setFormSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Student DB Lookup states
  const [studentLookupLoading, setStudentLookupLoading] = useState(false)
  const [studentLookupResult, setStudentLookupResult] = useState<{
    nim: string
    name: string
    prodi: string
    prodiCode: string | null
    officialProdiCode: string
    prodiName: string
    semester: number
    status: string
  } | null>(null)
  const [studentLookupError, setStudentLookupError] = useState<string | null>(null)

  // Periode Edit / Baru Modal
  const [showPeriodeModal, setShowPeriodeModal] = useState(false)
  const [periodeForm, setPeriodeForm] = useState<any>({
    nama: '',
    tahunAkademik: '',
    semester: '',
    pengajuanStart: '',
    pengajuanEnd: '',
    verifikasiProdiStart: '',
    verifikasiProdiEnd: '',
    keputusanAkademikStart: '',
    keputusanAkademikEnd: '',
    pengumumanDate: '',
    alasanPerpanjangan: '',
    keterangan: '',
    isActive: true,
  })
  const [mkConfirmModal, setMkConfirmModal] = useState<{
    open: boolean
    course: MataKuliahItem | null
    action: 'kategori' | 'canDrop'
    submitting: boolean
  }>({ open: false, course: null, action: 'kategori', submitting: false })

  // Set mounted
  useEffect(() => {
    setMounted(true)
  }, [])

  // Lock body scroll when any modal is open
  const isAnyModalOpen =
    showDetailModal || showActionModal || showPeriodeModal || extendModal.open || archiveModal.open || bulkActionModal.open || deletePeriodeModal.open

  useEffect(() => {
    if (isAnyModalOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isAnyModalOpen])

  // ESC key closes modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showActionModal && !actionSubmitting) setShowActionModal(false)
        else if (showDetailModal) setShowDetailModal(false)
        else if (showPeriodeModal) setShowPeriodeModal(false)
        else if (archiveModal.open && !archiveModal.submitting) {
          setArchiveModal({ open: false, item: null, isBatchAll: false, isRestore: false, submitting: false })
        }
        else if (extendModal.open && !extendModal.submitting) {
          setExtendModal({ open: false, period: null, newEnd: '', reason: '', submitting: false })
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showDetailModal, showActionModal, showPeriodeModal, extendModal, archiveModal, actionSubmitting])

  // Fetch data
  const fetchData = async (force = false) => {
    if (activeTab === 'periode-master') {
      fetchAbortRef.current?.abort()
      setLoading(false)
      return
    }

    const cacheKey = `${activeTab}|${page}|${pageSize}|${searchQuery}|${selectedProdi}|${selectedStatus}|${selectedPeriodeId}`
    const cached = pengguguranTabCache.get(cacheKey)
    if (!force && cached && Date.now() - cached.ts < PENGGUGURAN_CACHE_TTL_MS) {
      fetchAbortRef.current?.abort()
      fetchSeqRef.current += 1
      setItems(cached.data)
      setSelectedIds([])
      setTotalItems(cached.total)
      setSummary(cached.summary)
      setActivePeriode(cached.activePeriode)
      setCurrentUserRole(cached.currentUserRole)
      setUserProdiCode(cached.userProdiCode)
      setLoading(false)
      setInitialLoaded(true)
      return
    }

    fetchAbortRef.current?.abort()
    const controller = new AbortController()
    fetchAbortRef.current = controller
    const seq = ++fetchSeqRef.current

    try {
      setLoading(true)
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        search: searchQuery,
        prodi: selectedProdi,
        status: selectedStatus,
        periodeId: selectedPeriodeId,
        tab: activeTab,
      })

      const res = await fetch(`/api/akademik/pengguguran?${params.toString()}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      const json = await res.json()

      if (seq !== fetchSeqRef.current) return

      if (json.success) {
        setItems(json.data)
        setSelectedIds([])
        setTotalItems(json.meta.total)
        setSummary(json.summary)
        setActivePeriode(json.activePeriode)
        setCurrentUserRole(json.currentUserRole)
        setUserProdiCode(json.userProdiCode)
        pengguguranTabCache.set(cacheKey, {
          data: json.data,
          total: json.meta.total,
          summary: json.summary,
          activePeriode: json.activePeriode,
          currentUserRole: json.currentUserRole,
          userProdiCode: json.userProdiCode,
          ts: Date.now(),
        })
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      console.error('Failed to fetch pengguguran:', err)
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
        setInitialLoaded(true)
      }
    }
  }

  const handleTabChange = (newTab: 'semua' | 'verifikasi-prodi' | 'keputusan-akademik' | 'arsip' | 'periode-master') => {
    setActiveTab(newTab)
    setSelectedIds([])
    setPage(1)
    requestAnimationFrame(() => {
      tabBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // Load periodes list
  const fetchPeriodes = async () => {
    try {
      const res = await fetch('/api/akademik/pengguguran/periode')
      const json = await res.json()
      if (json.success) {
        setAllPeriodes(json.data)
      }
    } catch (err) {
      console.error('Failed to load periodes:', err)
    }
  }

  const fetchProdiPolicies = async () => {
    try {
      const res = await fetch('/api/akademik/pengguguran/prodi-policy')
      const json = await res.json()
      if (json.success) {
        setProdiPolicies(json.data)
      }
    } catch (err) {
      console.error('Failed to load prodi policies:', err)
    }
  }

  const handleSaveProdiPolicy = async (policy: ProdiPolicyItem) => {
    try {
      setSavingPolicyCode(policy.prodiCode)
      const res = await fetch('/api/akademik/pengguguran/prodi-policy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policy),
      })
      const json = await res.json()
      if (json.success) {
        showToast(json.message || 'Ketentuan prodi berhasil diperbarui.', 'success')
        fetchProdiPolicies()
      } else {
        showToast(json.error || 'Gagal memperbarui ketentuan prodi.', 'error')
      }
    } catch {
      showToast('Gagal menghubungi server.', 'error')
    } finally {
      setSavingPolicyCode(null)
    }
  }

  // Load courses for form
  const fetchCourses = async (prodi?: string, search?: string) => {
    try {
      const p = new URLSearchParams()
      if (prodi && prodi !== 'ALL') p.set('prodiCode', prodi)
      if (search) p.set('search', search)
      p.set('limit', '200')

      const res = await fetch(`/api/akademik/pengguguran/mata-kuliah?${p.toString()}`)
      const json = await res.json()
      if (json.success) {
        setMataKuliahList(json.data)
      }
    } catch (err) {
      console.error('Failed to load courses:', err)
    }
  }

  useEffect(() => {
    fetchData()
  }, [page, pageSize, searchQuery, selectedProdi, selectedStatus, selectedPeriodeId, activeTab])

  useEffect(() => {
    fetchPeriodes()
    fetchCourses()
    fetchProdiPolicies()
  }, [])

  // Auto-lookup Mahasiswa saat NIM diketik
  useEffect(() => {
    const trimmed = formNim.trim()
    if (!trimmed || trimmed.length < 5) {
      setStudentLookupResult(null)
      setStudentLookupError(null)
      return
    }

    const timer = setTimeout(async () => {
      try {
        setStudentLookupLoading(true)
        setStudentLookupError(null)
        const res = await fetch(`/api/akademik/pengguguran/mahasiswa-lookup?nim=${encodeURIComponent(trimmed)}`)
        const json = await res.json()
        if (json.success && json.student) {
          setStudentLookupResult(json.student)
          setFormNama(cleanStudentName(json.student.name))
          if (json.courses && json.courses.length > 0) {
            setMataKuliahList(json.courses)
          }
          setStudentLookupError(null)
        } else {
          setStudentLookupResult(null)
          setStudentLookupError(json.message || 'Data mahasiswa tidak ditemukan.')
        }
      } catch {
        setStudentLookupError('Gagal memverifikasi data NIM.')
      } finally {
        setStudentLookupLoading(false)
      }
    }, 350)

    return () => clearTimeout(timer)
  }, [formNim])

  // Filtered lists for special tabs
  const prodiPendingItems = useMemo(() => {
    return items.filter((it) => it.status === 'MENUNGGU_VERIFIKASI_PRODI')
  }, [items])

  const akademikPendingItems = useMemo(() => {
    return items.filter((it) => it.status === 'DISETUJUI_PRODI')
  }, [items])

  // Toggle multi-selection course
  const toggleCourseSelection = (course: MataKuliahItem) => {
    if (course.kategori === 'INTI') return
    setSelectedCourses((prev) => {
      const exists = prev.some((c) => c.id === course.id)
      if (exists) {
        return prev.filter((c) => c.id !== course.id)
      } else {
        return [...prev, course]
      }
    })
  }

  // Handle Form Submit (Multi-select course support)
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (selectedCourses.length === 0) {
      setFormError('Harap pilih minimal 1 mata kuliah Non-Inti yang ingin digugurkan.')
      return
    }

    if (!formNim.trim() || !formNama.trim() || !formAlasan.trim()) {
      setFormError('NIM, Nama Mahasiswa, dan Alasan pengguguran wajib diisi.')
      return
    }

    const targetProdiCode = studentLookupResult?.officialProdiCode || selectedCourses[0]?.prodiCode || 'FSAP'

    try {
      setFormSubmitting(true)
      const res = await fetch('/api/akademik/pengguguran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nim: formNim.trim(),
          namaMahasiswa: formNama.trim(),
          prodiCode: targetProdiCode,
          mataKuliahIds: selectedCourses.map((c) => c.id),
          alasan: formAlasan.trim(),
          periodeId: activePeriode?.id,
        }),
      })

      const json = await res.json()
      if (!res.ok) {
        setFormError(json.error || 'Gagal mengirim pengajuan.')
        return
      }

      // Success
      setSelectedCourses([])
      setStudentLookupResult(null)
      setFormNim('')
      setFormNama('')
      setFormAlasan('')
      showToast(
        json.count && json.count > 1
          ? `${json.count} pengajuan mata kuliah berhasil dibuat dan diteruskan ke Program Studi.`
          : 'Pengajuan pengguguran berhasil dibuat dan diteruskan ke Program Studi.',
        'success'
      )
      pengguguranTabCache.clear()
      fetchData(true)
    } catch (err: any) {
      setFormError(getSafeErrorMessage(err, 'Terjadi kendala saat mengirim pengajuan. Silakan coba kembali.'))
    } finally {
      setFormSubmitting(false)
    }
  }

  // Open Action Modal (Prodi or Akademik approval/rejection — mendukung per-MK!)
  const openActionDialog = (
    item: PengajuanItem,
    type: 'PRODI' | 'AKADEMIK',
    defaultDecision: 'SETUJU' | 'TOLAK',
    singleItemId?: string
  ) => {
    setSelectedItem(item)
    setActionType(type)
    setActionDecision(defaultDecision)
    setActionNotes('')

    const targetStatus = type === 'PRODI' ? 'MENUNGGU_VERIFIKASI_PRODI' : 'DISETUJUI_PRODI'
    const subItems = Array.isArray(item.items)
      ? item.items.filter((it) => it.status === targetStatus && (!singleItemId || it.id === singleItemId))
      : []
    const initDec: Record<string, { keputusan: 'SETUJU' | 'TOLAK'; catatan: string }> = {}
    for (const it of subItems) {
      initDec[it.id] = { keputusan: defaultDecision, catatan: '' }
    }
    setItemDecisions(initDec)
    setShowActionModal(true)
  }

  // Revert / Pembatalan keputusan (Prodi or Akademik) tanpa masuk riwayat alur persetujuan
  const handleRevertDecision = async (item: PengajuanItem, stage: 'PRODI' | 'AKADEMIK', itemId?: string) => {
    try {
      setActionSubmitting(true)
      const res = await fetch(`/api/akademik/pengguguran/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: stage === 'PRODI' ? 'revert-prodi' : 'revert-akademik',
          itemId,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        showToast(json.error || 'Gagal membatalkan keputusan.', 'error')
        return
      }
      showToast(json.message || 'Keputusan berhasil dibatalkan.', 'success')
      pengguguranTabCache.clear()
      fetchData(true)
      // Refresh detail modal state
      const detailRes = await fetch(`/api/akademik/pengguguran/${item.id}`, { cache: 'no-store' })
      if (detailRes.ok) {
        const detailJson = await detailRes.json()
        if (detailJson.success && detailJson.data) {
          setSelectedItem(detailJson.data)
        }
      }
    } catch {
      showToast('Terjadi kendala koneksi saat membatalkan keputusan.', 'error')
    } finally {
      setActionSubmitting(false)
    }
  }

  // Submit Action (Prodi or Akademik)
  const handleActionSubmit = async () => {
    if (!selectedItem) return

    const targetStatus = actionType === 'PRODI' ? 'MENUNGGU_VERIFIKASI_PRODI' : 'DISETUJUI_PRODI'
    const subItems = Array.isArray(selectedItem.items)
      ? selectedItem.items.filter((it) => it.status === targetStatus && itemDecisions[it.id] !== undefined)
      : []
    const hasSubItems = subItems.length > 0

    if (hasSubItems) {
      for (const it of subItems) {
        const dec = itemDecisions[it.id]
        if (dec?.keputusan === 'TOLAK' && (!dec.catatan || dec.catatan.trim().length < 5)) {
          showToast(`Alasan penolakan untuk ${it.kodeMatkul} wajib diisi (minimal 5 karakter).`, 'error')
          return
        }
      }
    } else if (actionDecision === 'TOLAK' && !actionNotes.trim()) {
      showToast('Alasan penolakan wajib dicantumkan.', 'error')
      return
    }

    try {
      setActionSubmitting(true)
      const endpoint =
        actionType === 'PRODI'
          ? `/api/akademik/pengguguran/${selectedItem.id}/verifikasi-prodi`
          : `/api/akademik/pengguguran/${selectedItem.id}/keputusan-akademik`

      const payload = hasSubItems
        ? {
            itemDecisions: subItems.map((it) => ({
              itemId: it.id,
              keputusan: itemDecisions[it.id]?.keputusan || actionDecision,
              catatan: itemDecisions[it.id]?.catatan?.trim() || undefined,
            })),
            catatan: actionNotes.trim() || undefined,
          }
        : {
            keputusan: actionDecision,
            catatan: actionNotes.trim(),
          }

      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const json = await res.json()
      if (!res.ok) {
        showToast(json.error || 'Gagal menyimpan keputusan.', 'error')
        return
      }

      setShowActionModal(false)
      if (json.data) {
        if (showDetailModal) {
          setSelectedItem((prev: any) => (prev ? { ...prev, ...json.data } : json.data))
        }
        setItems((prev) =>
          prev
            .map((it) => (it.id === selectedItem.id ? { ...it, ...json.data } : it))
            .filter((it) => (activeTab === 'arsip' ? it.isArchived : !it.isArchived))
        )
      }
      if (showDetailModal) {
        try {
          const detailRes = await fetch(`/api/akademik/pengguguran/${selectedItem.id}`, { cache: 'no-store' })
          const detailJson = await detailRes.json()
          if (detailJson.success && detailJson.data) {
            setSelectedItem(detailJson.data)
          }
        } catch {
          // keep current item
        }
      } else {
        setSelectedItem(null)
      }
      showToast(
        actionType === 'PRODI'
          ? 'Verifikasi Program Studi berhasil disimpan.'
          : 'Keputusan Akademik berhasil disimpan.',
        'success'
      )
      pengguguranTabCache.clear()
      fetchData(true)
    } catch (err) {
      console.error('Action submit error:', err)
      showToast('Terjadi kesalahan koneksi ke server.', 'error')
    } finally {
      setActionSubmitting(false)
    }
  }

  // Open Detail Modal
  const openDetailModal = async (item: PengajuanItem) => {
    try {
      const res = await fetch(`/api/akademik/pengguguran/${item.id}`)
      const json = await res.json()
      if (json.success) {
        setSelectedItem(json.data)
      } else {
        setSelectedItem(item)
      }
      setShowDetailModal(true)
    } catch {
      setSelectedItem(item)
      setShowDetailModal(true)
    }
  }

  // Handlers Arsip, Pulihkan & Hapus Permanen
  const handleArchiveConfirm = (item: PengajuanItem) => {
    setArchiveModal({
      open: true,
      item,
      isBatchAll: false,
      isRestore: false,
      isPermanentDelete: false,
      submitting: false,
    })
  }

  const handleRestoreConfirm = (item: PengajuanItem) => {
    setArchiveModal({
      open: true,
      item,
      isBatchAll: false,
      isRestore: true,
      isPermanentDelete: false,
      submitting: false,
    })
  }

  const handleDeleteArchivedConfirm = (item: PengajuanItem) => {
    setArchiveModal({
      open: true,
      item,
      isBatchAll: false,
      selectedBatchIds: [],
      isRestore: false,
      isPermanentDelete: true,
      submitting: false,
    })
  }

  const handleBatchArchiveSelectedConfirm = (ids: string[]) => {
    setArchiveModal({
      open: true,
      item: null,
      isBatchAll: false,
      selectedBatchIds: ids,
      isRestore: false,
      isPermanentDelete: false,
      submitting: false,
    })
  }

  const handleBatchRestoreSelectedConfirm = (ids: string[]) => {
    setArchiveModal({
      open: true,
      item: null,
      isBatchAll: false,
      selectedBatchIds: ids,
      isRestore: true,
      isPermanentDelete: false,
      submitting: false,
    })
  }

  const handleBatchDeleteSelectedConfirm = (ids: string[]) => {
    setArchiveModal({
      open: true,
      item: null,
      isBatchAll: false,
      selectedBatchIds: ids,
      isRestore: false,
      isPermanentDelete: true,
      submitting: false,
    })
  }

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const toggleSelectAll = (visibleItems: PengajuanItem[]) => {
    const visibleIds = visibleItems.map((it) => it.id)
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)))
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])))
    }
  }

  const isAllVisibleSelected = (visibleItems: PengajuanItem[]) => {
    return visibleItems.length > 0 && visibleItems.every((it) => selectedIds.includes(it.id))
  }

  const openBulkActionDialog = (type: 'PRODI' | 'AKADEMIK', decision: 'SETUJU' | 'TOLAK', ids: string[]) => {
    setBulkActionModal({
      open: true,
      type,
      decision,
      ids,
      notes: '',
      submitting: false,
    })
  }

  const handleBulkActionSubmit = async () => {
    if (bulkActionModal.decision === 'TOLAK' && bulkActionModal.notes.trim().length < 5) {
      showToast('Alasan penolakan wajib dicantumkan (minimal 5 karakter).', 'error')
      return
    }
    try {
      setBulkActionModal((prev) => ({ ...prev, submitting: true }))
      const action = bulkActionModal.type === 'PRODI' ? 'batch-verifikasi-prodi' : 'batch-keputusan-akademik'
      const res = await fetch('/api/akademik/pengguguran', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ids: bulkActionModal.ids,
          keputusan: bulkActionModal.decision,
          catatan: bulkActionModal.notes.trim(),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        showToast(json.error || 'Gagal memproses pengajuan terpilih.', 'error')
        return
      }
      showToast(json.message || 'Pengajuan terpilih berhasil diproses.', 'success')
      setBulkActionModal({ open: false, type: 'PRODI', decision: 'SETUJU', ids: [], notes: '', submitting: false })
      setSelectedIds([])
      pengguguranTabCache.clear()
      fetchData(true)
    } catch {
      showToast('Terjadi kesalahan koneksi saat memproses pengajuan.', 'error')
    } finally {
      setBulkActionModal((prev) => ({ ...prev, submitting: false }))
    }
  }

  const handleArchiveAllConfirm = () => {
    setArchiveModal({
      open: true,
      item: null,
      isBatchAll: true,
      selectedBatchIds: [],
      isRestore: false,
      isPermanentDelete: false,
      submitting: false,
    })
  }

  const handleArchiveSubmit = async () => {
    try {
      setArchiveModal((prev) => ({ ...prev, submitting: true }))
      if (archiveModal.selectedBatchIds && archiveModal.selectedBatchIds.length > 0) {
        const action = archiveModal.isPermanentDelete
          ? 'delete-selected'
          : archiveModal.isRestore
          ? 'restore-selected'
          : 'archive-selected'
        const res = await fetch('/api/akademik/pengguguran', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            ids: archiveModal.selectedBatchIds,
          }),
        })
        const json = await res.json()
        if (json.success) {
          showToast(json.message || 'Operasi massal berhasil dijalankan.', 'success')
          setArchiveModal({ open: false, item: null, isBatchAll: false, selectedBatchIds: [], isRestore: false, isPermanentDelete: false, submitting: false })
          setSelectedIds([])
          pengguguranTabCache.clear()
          fetchData(true)
        } else {
          showToast(json.error || 'Gagal memproses pengajuan terpilih', 'error')
        }
      } else if (archiveModal.isPermanentDelete && archiveModal.item) {
        const res = await fetch(`/api/akademik/pengguguran/${archiveModal.item.id}?permanent=true`, {
          method: 'DELETE',
        })
        const json = await res.json()
        if (json.success) {
          showToast(json.message || 'Pengajuan berhasil dihapus secara permanen dari arsip.', 'success')
          setArchiveModal({ open: false, item: null, isBatchAll: false, isRestore: false, isPermanentDelete: false, submitting: false })
          pengguguranTabCache.clear()
          fetchData(true)
        } else {
          showToast(json.error || 'Gagal menghapus pengajuan secara permanen', 'error')
        }
      } else if (archiveModal.isBatchAll) {
        const res = await fetch('/api/akademik/pengguguran', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'archive-all-finished',
            periodeId: selectedPeriodeId,
          }),
        })
        const json = await res.json()
        if (json.success) {
          showToast(json.message || 'Pengajuan selesai atau ditolak berhasil dipindahkan ke menu Arsip.', 'success')
          setArchiveModal({ open: false, item: null, isBatchAll: false, isRestore: false, isPermanentDelete: false, submitting: false })
          pengguguranTabCache.clear()
          fetchData(true)
        } else {
          showToast(json.error || 'Gagal memindahkan ke arsip', 'error')
        }
      } else if (archiveModal.item) {
        const action = archiveModal.isRestore ? 'restore' : 'archive'
        const res = await fetch(`/api/akademik/pengguguran/${archiveModal.item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        })
        const json = await res.json()
        if (json.success) {
          showToast(
            json.message ||
              (archiveModal.isRestore ? 'Pengajuan berhasil dipulihkan ke daftar aktif.' : 'Pengajuan berhasil dipindahkan ke Arsip.'),
            'success'
          )
          setArchiveModal({ open: false, item: null, isBatchAll: false, isRestore: false, isPermanentDelete: false, submitting: false })
          pengguguranTabCache.clear()
          fetchData(true)
        } else {
          showToast(json.error || 'Gagal mengubah status arsip', 'error')
        }
      }
    } catch {
      showToast('Terjadi kesalahan koneksi saat memproses pengajuan.', 'error')
    } finally {
      setArchiveModal((prev) => ({ ...prev, submitting: false }))
    }
  }

  // Toggle Course Category (Admin Master MK)
  const handleToggleKategori = async (course: MataKuliahItem) => {
    const nextKategori = course.kategori === 'INTI' ? 'NON_INTI' : 'INTI'
    const nextLabel = nextKategori === 'INTI' ? 'Inti' : 'Non-Inti'
    try {
      const res = await fetch('/api/akademik/pengguguran/mata-kuliah', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: course.id, kategori: nextKategori }),
      })
      const json = await res.json()
      if (json.success) {
        showToast(`Kategori mata kuliah ${course.kodeMatkul} berhasil diubah ke ${nextLabel}.`, 'success')
        fetchCourses()
      } else {
        showToast(json.error || 'Gagal mengubah kategori', 'error')
      }
    } catch {
      showToast('Gagal menghubungi server.', 'error')
    }
  }

  // Toggle Non-Inti canDrop Policy (Kebijakan Prodi)
  const handleToggleCanDrop = async (course: MataKuliahItem) => {
    const nextCanDrop = course.canDrop === false ? true : false
    try {
      const res = await fetch('/api/akademik/pengguguran/mata-kuliah', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: course.id, canDrop: nextCanDrop }),
      })
      const json = await res.json()
      if (json.success) {
        showToast(
          nextCanDrop
            ? `Mata kuliah ${course.kodeMatkul} kini dapat diajukan untuk pengguguran.`
            : `Mata kuliah ${course.kodeMatkul} ditandai tidak dapat dibebaskan (Kebijakan Prodi).`,
          'success'
        )
        fetchCourses()
      } else {
        showToast(json.error || 'Gagal mengubah kebijakan mata kuliah', 'error')
      }
    } catch {
      showToast('Gagal menghubungi server.', 'error')
    }
  }

  // Handle Extend Period Submit
  const handleExtendSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!extendModal.period) return
    if (!extendModal.newEnd) {
      showToast('Batas tanggal dan jam akhir pengajuan baru wajib diisi.', 'error')
      return
    }
    if (!extendModal.reason.trim()) {
      showToast('Alasan resmi perpanjangan periode wajib dicantumkan.', 'error')
      return
    }

    try {
      setExtendModal((prev) => ({ ...prev, submitting: true }))
      const wibIso = extendModal.newEnd.length === 16 ? `${extendModal.newEnd}:00+07:00` : extendModal.newEnd
      const res = await fetch(`/api/akademik/pengguguran/periode/${extendModal.period.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pengajuanEnd: wibIso,
          verifikasiProdiEnd: wibIso,
          keputusanAkademikEnd: wibIso,
          pengumumanDate: wibIso,
          alasanPerpanjangan: extendModal.reason.trim(),
        }),
      })
      const json = await res.json()
      if (json.success) {
        showToast('Batas akhir seluruh tahapan periode berhasil diperpanjang.', 'success')
        setExtendModal({ open: false, period: null, newEnd: '', reason: '', submitting: false })
        fetchPeriodes()
        pengguguranTabCache.clear()
        fetchData(true)
      } else {
        showToast(json.error || 'Gagal memperpanjang periode', 'error')
        setExtendModal((prev) => ({ ...prev, submitting: false }))
      }
    } catch {
      showToast('Gagal menghubungi server.', 'error')
      setExtendModal((prev) => ({ ...prev, submitting: false }))
    }
  }

  // Role permissions
  const canVerifyProdi = currentUserRole === 'kaprodi' || currentUserRole === 'superadmin'
  const canDecideAkademik = currentUserRole === 'akademik' || currentUserRole === 'superadmin'
  const canManagePeriode = currentUserRole === 'superadmin' || currentUserRole === 'akademik'

  const openPdfDataUrl = (dataUrl: string) => {
    try {
      if (dataUrl.startsWith('data:')) {
        const [meta, base64] = dataUrl.split(',')
        const mimeMatch = meta.match(/data:([^;]+)/)
        const mime = mimeMatch ? mimeMatch[1] : 'application/pdf'
        const binary = atob(base64)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i)
        }
        const blob = new Blob([bytes], { type: mime })
        const blobUrl = URL.createObjectURL(blob)
        window.open(blobUrl, '_blank', 'noopener,noreferrer')
        return
      }
      window.open(dataUrl, '_blank', 'noopener,noreferrer')
    } catch {
      showToast('Gagal membuka berkas PDF.', 'error')
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Page Header Banner */}
      <PageBanner
        title="Pengguguran Mata Kuliah"
        description="Layanan pengelolaan, verifikasi Program Studi, dan penetapan permohonan pengguguran mata kuliah mahasiswa FHISIP Universitas Terbuka."
      />

      {/* 2. Timeline Status Alert (Skeleton hanya saat muat awal, tetap stabil saat pindah tab) */}
      {!initialLoaded && loading ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-4 animate-pulse">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-200"></div>
              <div className="space-y-2">
                <div className="h-4 w-52 bg-slate-200 rounded"></div>
                <div className="h-3 w-36 bg-slate-100 rounded"></div>
              </div>
            </div>
            <div className="h-7 w-40 bg-slate-100 rounded-md"></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50 space-y-2">
                <div className="h-3.5 w-28 bg-slate-200 rounded"></div>
                <div className="h-2.5 w-32 bg-slate-100 rounded"></div>
              </div>
            ))}
          </div>
        </div>
      ) : activePeriode ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-ut-navy border border-blue-100 flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5 text-ut-navy" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{activePeriode.nama}</h3>
                <p className="text-xs text-slate-500">
                  Tahun Akademik {activePeriode.tahunAkademik}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              {activePeriode.timeline.isPengajuanOpen ? (
                <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span>Pengajuan dibuka ({activePeriode.timeline.daysRemainingPengajuan} hari lagi)</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-slate-500 text-xs font-semibold">
                  <Clock className="w-4 h-4" />
                  <span>
                    {activePeriode.timeline.isVerifikasiProdiOpen
                      ? `Verifikasi prodi berjalan (${activePeriode.timeline.daysRemainingVerifikasi} hari lagi)`
                      : activePeriode.timeline.isKeputusanAkademikOpen
                      ? `Penetapan akademik berjalan (${activePeriode.timeline.daysRemainingAkademik} hari lagi)`
                      : 'Tahap pengajuan telah ditutup'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div
              className={`p-3 rounded-xl border transition ${
                activePeriode.timeline.isPengajuanOpen
                  ? 'bg-slate-50/90 border-slate-300 text-slate-900 shadow-2xs'
                  : 'bg-slate-50/50 border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>1. Pengajuan Mahasiswa</span>
                <span className={`text-[11px] font-semibold ${activePeriode.timeline.isPengajuanOpen ? 'text-emerald-700' : 'text-slate-400'}`}>
                  {activePeriode.timeline.isPengajuanOpen ? 'Buka' : 'Tutup'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {formatWIBDateShort(activePeriode.pengajuanStart)} &ndash; {formatWIBDateShort(activePeriode.pengajuanEnd)}
              </p>
            </div>

            <div
              className={`p-3 rounded-xl border transition ${
                activePeriode.timeline.isVerifikasiProdiOpen
                  ? 'bg-slate-50/90 border-slate-300 text-slate-900 shadow-2xs'
                  : 'bg-slate-50/50 border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>2. Verifikasi Program Studi</span>
                <span className={`text-[11px] font-semibold ${activePeriode.timeline.isVerifikasiProdiOpen ? 'text-blue-700' : 'text-slate-400'}`}>
                  {activePeriode.timeline.isVerifikasiProdiOpen ? 'Berjalan' : 'Tutup'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {formatWIBDateShort(activePeriode.verifikasiProdiStart)} &ndash; {formatWIBDateShort(activePeriode.verifikasiProdiEnd)}
              </p>
            </div>

            <div
              className={`p-3 rounded-xl border transition ${
                activePeriode.timeline.isKeputusanAkademikOpen
                  ? 'bg-slate-50/90 border-slate-300 text-slate-900 shadow-2xs'
                  : 'bg-slate-50/50 border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>3. Keputusan Akademik</span>
                <span className={`text-[11px] font-semibold ${activePeriode.timeline.isKeputusanAkademikOpen ? 'text-purple-700' : 'text-slate-400'}`}>
                  {activePeriode.timeline.isKeputusanAkademikOpen ? 'Berjalan' : 'Tutup'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {formatWIBDateShort(activePeriode.keputusanAkademikStart)} &ndash; {formatWIBDateShort(activePeriode.keputusanAkademikEnd)}
              </p>
            </div>

            <div
              className={`p-3 rounded-xl border transition ${
                activePeriode.timeline.currentStage === 'PENGUMUMAN' ||
                activePeriode.timeline.currentStage === 'SELESAI'
                  ? 'bg-slate-50/90 border-slate-300 text-slate-900 shadow-2xs'
                  : 'bg-slate-50/50 border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>4. Pengumuman Hasil</span>
                <span
                  className={`text-[11px] font-semibold ${
                    activePeriode.timeline.currentStage === 'PENGUMUMAN' ||
                    activePeriode.timeline.currentStage === 'SELESAI'
                      ? 'text-emerald-700'
                      : 'text-slate-500'
                  }`}
                >
                  {activePeriode.timeline.currentStage === 'PENGUMUMAN' ||
                  activePeriode.timeline.currentStage === 'SELESAI'
                    ? 'Berjalan'
                    : 'Terjadwal'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {formatWIBDateShort(activePeriode.pengajuanStart)} &ndash; {formatWIBDateShort(activePeriode.pengumumanDate)}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3 shadow-2xs">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Belum Ada Periode Pengguguran Aktif</p>
            <p className="mt-0.5 text-slate-600">
              Saat ini belum ada periode pengajuan yang aktif. Silakan aktifkan atau jadwalkan periode baru pada tab &quot;Pengaturan Jadwal &amp; Mata Kuliah&quot;.
            </p>
          </div>
        </div>
      )}

      {/* 3. Summary Metric Cards (Aksen border atas elegan & konsisten) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Aktif', val: summary.total, icon: Layers, borderColor: 'border-t-slate-700', iconBg: 'bg-slate-100 text-slate-700' },
          { label: 'Menunggu Program Studi', val: summary.menungguProdi, icon: Clock, borderColor: 'border-t-amber-500', iconBg: 'bg-amber-50 text-amber-700' },
          { label: 'Disetujui Program Studi', val: summary.disetujuiProdi, icon: CheckCircle2, borderColor: 'border-t-blue-600', iconBg: 'bg-blue-50 text-blue-700' },
          { label: 'Disetujui Akhir', val: summary.disetujuiAkademik, icon: ShieldCheck, borderColor: 'border-t-emerald-600', iconBg: 'bg-emerald-50 text-emerald-700' },
          { label: 'Ditolak', val: summary.ditolak, icon: XCircle, borderColor: 'border-t-rose-500', iconBg: 'bg-rose-50 text-rose-700' },
          { label: 'Diarsipkan', val: summary.arsip, icon: Archive, borderColor: 'border-t-slate-400', iconBg: 'bg-slate-100 text-slate-600' },
        ].map((s) => (
          <div
            key={s.label}
            className={`bg-white p-3.5 rounded-xl border border-slate-200/90 border-t-2 ${s.borderColor} shadow-2xs hover:shadow-xs transition`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">{s.label}</span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${s.iconBg}`}>
                <s.icon className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">{s.val}</div>
          </div>
        ))}
      </div>

      {/* 4. Nav Tabs (Desain satu sistem bar yang rapi dan seragam) */}
      <div
        ref={tabBarRef}
        className="scroll-mt-20 flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl"
      >
        <button
          onClick={() => handleTabChange('semua')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 ${
            activeTab === 'semua'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-slate-500" />
          <span>Semua Pengajuan</span>
          <span className="px-1.5 py-0.2 rounded-md bg-slate-100 text-[10px] font-bold text-slate-700">
            {summary.total}
          </span>
        </button>

        {canVerifyProdi && (
          <button
            onClick={() => handleTabChange('verifikasi-prodi')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 ${
              activeTab === 'verifikasi-prodi'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            <span>Verifikasi Program Studi</span>
            <span className="px-1.5 py-0.2 rounded-md bg-amber-50 text-[10px] font-bold text-amber-800 border border-amber-200">
              {summary.menungguProdi}
            </span>
          </button>
        )}

        {canDecideAkademik && (
          <button
            onClick={() => handleTabChange('keputusan-akademik')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 ${
              activeTab === 'keputusan-akademik'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>Keputusan Akademik</span>
            <span className="px-1.5 py-0.2 rounded-md bg-blue-50 text-[10px] font-bold text-blue-800 border border-blue-200">
              {summary.disetujuiProdi}
            </span>
          </button>
        )}

        <button
          onClick={() => handleTabChange('arsip')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 ${
            activeTab === 'arsip'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <Archive className="w-3.5 h-3.5 text-slate-500" />
          <span>Arsip Pengajuan</span>
          <span className="px-1.5 py-0.2 rounded-md bg-slate-100 text-[10px] font-bold text-slate-700">
            {summary.arsip}
          </span>
        </button>

        {canManagePeriode && (
          <button
            onClick={() => handleTabChange('periode-master')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 ${
              activeTab === 'periode-master'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-ut-navy" />
            <span>Pengaturan Jadwal &amp; Mata Kuliah</span>
          </button>
        )}
      </div>

      {/* 5. Main Tab Content */}
      {activeTab === 'semua' && (
        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
          {/* Filters Bar */}
          <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col md:flex-row items-center justify-between gap-3 bg-slate-50/50">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari NIM, nama, kode mata kuliah, atau nomor pengajuan..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy"
                />
              </div>

              {/* Filter Prodi */}
              <select
                value={selectedProdi}
                onChange={(e) => {
                  setSelectedProdi(e.target.value)
                  setPage(1)
                }}
                className="px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy"
              >
                <option value="ALL">Semua Program Studi</option>
                {PRODI_OPTIONS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>

              {/* Filter Status */}
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value)
                  setPage(1)
                }}
                className="px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy"
              >
                <option value="ALL">Semua Status</option>
                <option value="MENUNGGU_VERIFIKASI_PRODI">Menunggu Prodi</option>
                <option value="DISETUJUI_PRODI">Disetujui Prodi</option>
                <option value="DISETUJUI_AKADEMIK">Disetujui Akademik (Selesai)</option>
                <option value="DITOLAK_PRODI">Ditolak Prodi</option>
                <option value="DITOLAK_AKADEMIK">Ditolak Akademik</option>
              </select>

              {/* Filter Periode */}
              <select
                value={selectedPeriodeId}
                onChange={(e) => {
                  setSelectedPeriodeId(e.target.value)
                  setPage(1)
                }}
                className="px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy"
              >
                <option value="ALL">Semua Periode</option>
                {allPeriodes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama} {p.isActive ? '(Aktif)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              {summary.disetujuiAkademik + summary.ditolak > 0 && (
                <button
                  onClick={handleArchiveAllConfirm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-amber-900 text-xs font-semibold transition shadow-2xs"
                  title="Pindahkan pengajuan yang sudah selesai atau ditolak ke menu Arsip"
                >
                  <FolderArchive className="w-3.5 h-3.5 text-amber-700" />
                  <span>Pindahkan Selesai/Ditolak ke Arsip ({summary.disetujuiAkademik + summary.ditolak})</span>
                </button>
              )}
              <button
                onClick={() => fetchData(true)}
                className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                title="Refresh Data"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Bulk Action Bar (Tab Semua) */}
          {selectedIds.length > 0 && (() => {
            const selectedItems = items.filter((it) => selectedIds.includes(it.id))
            const prodiEligibleIds = selectedItems.filter((it) => it.status === 'MENUNGGU_VERIFIKASI_PRODI').map((it) => it.id)
            const akademikEligibleIds = selectedItems.filter((it) => it.status === 'DISETUJUI_PRODI').map((it) => it.id)
            const archiveEligibleIds = selectedItems
              .filter((it) => ['DISETUJUI_AKADEMIK', 'DITOLAK_PRODI', 'DITOLAK_AKADEMIK'].includes(it.status))
              .map((it) => it.id)

            return (
              <div className="px-4 py-2.5 bg-blue-50/90 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-blue-950 flex items-center gap-2">
                  <span>{selectedIds.length} pengajuan dipilih</span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[11px] text-blue-700 hover:underline font-medium"
                  >
                    Batal Pilih
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canVerifyProdi && prodiEligibleIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => openBulkActionDialog('PRODI', 'SETUJU', prodiEligibleIds)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs transition"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Setujui Prodi ({prodiEligibleIds.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openBulkActionDialog('PRODI', 'TOLAK', prodiEligibleIds)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-2xs transition"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Tolak Prodi ({prodiEligibleIds.length})</span>
                      </button>
                    </>
                  )}
                  {canDecideAkademik && akademikEligibleIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => openBulkActionDialog('AKADEMIK', 'SETUJU', akademikEligibleIds)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs transition"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Setujui Akhir ({akademikEligibleIds.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openBulkActionDialog('AKADEMIK', 'TOLAK', akademikEligibleIds)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-2xs transition"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Tolak Akademik ({akademikEligibleIds.length})</span>
                      </button>
                    </>
                  )}
                  {archiveEligibleIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleBatchArchiveSelectedConfirm(archiveEligibleIds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shadow-2xs transition"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Arsipkan ({archiveEligibleIds.length})</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })()}

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/80 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={isAllVisibleSelected(items)}
                      onChange={() => toggleSelectAll(items)}
                      className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                      aria-label="Pilih semua pengajuan"
                    />
                  </th>
                  <th className="px-3 py-3">No. Pengajuan</th>
                  <th className="px-3 py-3">Mahasiswa</th>
                  <th className="px-3 py-3">Program Studi</th>
                  <th className="px-3 py-3">Mata Kuliah</th>
                  <th className="px-3 py-3">Tanggal Diajukan</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-ut-navy" />
                      <span>Memuat data pengajuan...</span>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-400">
                      <BookX className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      <p className="font-semibold text-slate-600">Belum ada pengajuan pengguguran mata kuliah</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Pengajuan baru dari mahasiswa akan tampil di daftar ini.
                      </p>
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const st = STATUS_MAP[item.status] || {
                      label: item.status,
                      badgeBg: 'bg-slate-50 text-slate-700 border-slate-200',
                    }
                    const isChecked = selectedIds.includes(item.id)
                    const subItems: any[] = Array.isArray(item.items) && item.items.length > 0 ? item.items : []

                    return (
                      <tr key={item.id} className={`transition ${isChecked ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'}`}>
                        <td className="pl-4 pr-2 py-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectId(item.id)}
                            className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                            aria-label={`Pilih ${item.nomorPengajuan}`}
                          />
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-ut-blue shrink-0" />
                            <span>{item.nomorPengajuan}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900 leading-snug">{cleanStudentName(item.namaMahasiswa)}</div>
                          <div className="text-[11px] text-slate-500">NIM: {item.nim}</div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-semibold text-slate-800 leading-snug block">{getProdiNameByCode(item.prodiCode)}</span>
                        </td>
                        <td className="px-3 py-3 max-w-[260px]">
                          {subItems.length > 0 ? (
                            <div className="space-y-1">
                              {subItems.slice(0, 3).map((it: any) => (
                                <div key={it.id} className="text-slate-800 leading-snug">
                                  <span className="font-bold text-slate-900">{it.kodeMatkul}</span>{' '}
                                  <span className="text-slate-600">
                                    &ndash; {String(it.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                                  </span>{' '}
                                  <span className="text-[11px] text-slate-400 whitespace-nowrap">({it.sks} SKS)</span>
                                </div>
                              ))}
                              {subItems.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => openDetailModal(item)}
                                  className="text-[11px] font-semibold text-blue-700 hover:underline pt-0.5 inline-block"
                                >
                                  +{subItems.length - 3} mata kuliah lainnya (Lihat Detail)
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-800 leading-snug">
                              <span className="font-bold text-slate-900">{item.kodeMatkul}</span>{' '}
                              <span className="text-slate-600">
                                &ndash; {String(item.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                              </span>{' '}
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">({item.sks} SKS)</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-600 max-w-[140px]">
                          <span className="inline-flex items-start gap-1.5 leading-snug">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>{formatWIBDate(item.createdAt)}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 max-w-[145px]">
                          <span
                            className={`inline-flex items-start gap-1.5 text-xs font-semibold leading-snug ${
                              item.status.includes('DITOLAK')
                                ? 'text-rose-700'
                                : item.status === 'DISETUJUI_AKADEMIK' || item.status === 'DISETUJUI_PRODI'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.status.includes('DITOLAK') ? (
                              <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            ) : item.status === 'DISETUJUI_AKADEMIK' || item.status === 'DISETUJUI_PRODI' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            )}
                            <span>{st.label}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => openDetailModal(item)}
                              title="Lihat Detail Pengajuan"
                              className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#002B49] transition active:scale-95"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {['DISETUJUI_AKADEMIK', 'DITOLAK_PRODI', 'DITOLAK_AKADEMIK'].includes(item.status) && (
                              <button
                                onClick={() => handleArchiveConfirm(item)}
                                className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-amber-800 hover:bg-amber-50 hover:border-amber-200 transition active:scale-95"
                                title="Pindahkan ke Arsip"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={page}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* Tab: Verifikasi Prodi */}
      {activeTab === 'verifikasi-prodi' && (
        <div className="space-y-4">
          <div className="bg-amber-50/90 border border-amber-200 text-amber-900 rounded-2xl p-4 flex items-start gap-3 shadow-2xs">
            <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-sm">Verifikasi Program Studi</p>
              <p className="mt-0.5 text-amber-800">
                Daftar pengajuan berikut menunggu pemeriksaan oleh Program Studi. Pengajuan yang disetujui akan diteruskan ke Bagian Akademik.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            {selectedIds.length > 0 && (() => {
              const selectedProdiIds = prodiPendingItems.filter((it) => selectedIds.includes(it.id)).map((it) => it.id)
              if (selectedProdiIds.length === 0) return null
              return (
                <div className="px-4 py-2.5 bg-amber-50/90 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-amber-950 flex items-center gap-2">
                    <span>{selectedProdiIds.length} pengajuan terpilih untuk verifikasi Prodi</span>
                    <button type="button" onClick={() => setSelectedIds([])} className="text-[11px] text-amber-800 hover:underline font-medium">
                      Batal Pilih
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openBulkActionDialog('PRODI', 'SETUJU', selectedProdiIds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Setujui Terpilih ({selectedProdiIds.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openBulkActionDialog('PRODI', 'TOLAK', selectedProdiIds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-2xs transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak Terpilih ({selectedProdiIds.length})</span>
                    </button>
                  </div>
                </div>
              )
            })()}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/80 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="pl-4 pr-2 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={isAllVisibleSelected(prodiPendingItems)}
                        onChange={() => toggleSelectAll(prodiPendingItems)}
                        className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                        aria-label="Pilih semua pengajuan verifikasi prodi"
                      />
                    </th>
                    <th className="px-3 py-3">No. Pengajuan</th>
                    <th className="px-3 py-3">Mahasiswa</th>
                    <th className="px-3 py-3">Program Studi</th>
                    <th className="px-3 py-3">Mata Kuliah</th>
                    <th className="px-3 py-3">Alasan</th>
                    <th className="px-3 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {prodiPendingItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-slate-400">
                        <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
                        <p className="font-semibold text-slate-600">Tidak ada pengajuan yang menunggu verifikasi Program Studi saat ini.</p>
                      </td>
                    </tr>
                  ) : (
                    prodiPendingItems.map((item) => {
                      const isChecked = selectedIds.includes(item.id)
                      const subItems: any[] = Array.isArray(item.items) && item.items.length > 0 ? item.items : []
                      return (
                      <tr key={item.id} className={`transition ${isChecked ? 'bg-amber-50/50' : 'hover:bg-slate-50/80'}`}>
                        <td className="pl-4 pr-2 py-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectId(item.id)}
                            className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-ut-blue shrink-0" />
                            <span>{item.nomorPengajuan}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900 leading-snug">{cleanStudentName(item.namaMahasiswa)}</div>
                          <div className="text-[11px] text-slate-500">NIM: {item.nim}</div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-semibold text-slate-800 leading-snug block">{getProdiNameByCode(item.prodiCode)}</span>
                        </td>
                        <td className="px-3 py-3 max-w-[260px]">
                          {subItems.length > 0 ? (
                            <div className="space-y-1">
                              {subItems.slice(0, 3).map((it: any) => (
                                <div key={it.id} className="text-slate-800 leading-snug">
                                  <span className="font-bold text-slate-900">{it.kodeMatkul}</span>{' '}
                                  <span className="text-slate-600">
                                    &ndash; {String(it.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                                  </span>{' '}
                                  <span className="text-[11px] text-slate-400 whitespace-nowrap">({it.sks} SKS)</span>
                                </div>
                              ))}
                              {subItems.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => openDetailModal(item)}
                                  className="text-[11px] font-semibold text-blue-700 hover:underline pt-0.5 inline-block"
                                >
                                  +{subItems.length - 3} mata kuliah lainnya (Lihat Detail)
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-800 leading-snug">
                              <span className="font-bold text-slate-900">{item.kodeMatkul}</span>{' '}
                              <span className="text-slate-600">
                                &ndash; {String(item.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                              </span>{' '}
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">({item.sks} SKS)</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 max-w-[200px]">
                          <p className="text-slate-600 line-clamp-2 leading-snug">{item.alasan}</p>
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openDetailModal(item)}
                            title="Lihat Detail Pengajuan"
                            className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#002B49] transition active:scale-95"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Keputusan Akademik */}
      {activeTab === 'keputusan-akademik' && (
        <div className="space-y-4">
          <div className="bg-blue-50/90 border border-blue-200 text-blue-900 rounded-2xl p-4 flex items-start gap-3 shadow-2xs">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-sm">Keputusan Bagian Akademik</p>
              <p className="mt-0.5 text-blue-800">
                Daftar pengajuan berikut telah disetujui oleh Program Studi dan menunggu penetapan akhir dari Bagian Akademik.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            {selectedIds.length > 0 && (() => {
              const selectedAkademikIds = akademikPendingItems.filter((it) => selectedIds.includes(it.id)).map((it) => it.id)
              if (selectedAkademikIds.length === 0) return null
              return (
                <div className="px-4 py-2.5 bg-blue-50/90 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-blue-950 flex items-center gap-2">
                    <span>{selectedAkademikIds.length} pengajuan terpilih untuk keputusan Akademik</span>
                    <button type="button" onClick={() => setSelectedIds([])} className="text-[11px] text-blue-700 hover:underline font-medium">
                      Batal Pilih
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openBulkActionDialog('AKADEMIK', 'SETUJU', selectedAkademikIds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Setujui Akhir Terpilih ({selectedAkademikIds.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openBulkActionDialog('AKADEMIK', 'TOLAK', selectedAkademikIds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-2xs transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak Terpilih ({selectedAkademikIds.length})</span>
                    </button>
                  </div>
                </div>
              )
            })()}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/80 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="pl-4 pr-2 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={isAllVisibleSelected(akademikPendingItems)}
                        onChange={() => toggleSelectAll(akademikPendingItems)}
                        className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                        aria-label="Pilih semua pengajuan keputusan akademik"
                      />
                    </th>
                    <th className="px-3 py-3">No. Pengajuan</th>
                    <th className="px-3 py-3">Mahasiswa</th>
                    <th className="px-3 py-3">Program Studi</th>
                    <th className="px-3 py-3">Mata Kuliah</th>
                    <th className="px-3 py-3">Status Program Studi</th>
                    <th className="px-3 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {akademikPendingItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-slate-400">
                        <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
                        <p className="font-semibold text-slate-600">Tidak ada pengajuan yang menunggu keputusan Akademik saat ini.</p>
                      </td>
                    </tr>
                  ) : (
                    akademikPendingItems.map((item) => {
                      const isChecked = selectedIds.includes(item.id)
                      const subItems: any[] = Array.isArray(item.items) && item.items.length > 0 ? item.items : []
                      return (
                      <tr key={item.id} className={`transition ${isChecked ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'}`}>
                        <td className="pl-4 pr-2 py-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectId(item.id)}
                            className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-ut-blue shrink-0" />
                            <span>{item.nomorPengajuan}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900 leading-snug">{cleanStudentName(item.namaMahasiswa)}</div>
                          <div className="text-[11px] text-slate-500">NIM: {item.nim}</div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-semibold text-slate-800 leading-snug block">{getProdiNameByCode(item.prodiCode)}</span>
                        </td>
                        <td className="px-3 py-3 max-w-[260px]">
                          {subItems.length > 0 ? (
                            <div className="space-y-1">
                              {subItems.slice(0, 3).map((it: any) => (
                                <div key={it.id} className="text-slate-800 leading-snug">
                                  <span className="font-bold text-slate-900">{it.kodeMatkul}</span>{' '}
                                  <span className="text-slate-600">
                                    &ndash; {String(it.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                                  </span>{' '}
                                  <span className="text-[11px] text-slate-400 whitespace-nowrap">({it.sks} SKS)</span>
                                </div>
                              ))}
                              {subItems.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => openDetailModal(item)}
                                  className="text-[11px] font-semibold text-blue-700 hover:underline pt-0.5 inline-block"
                                >
                                  +{subItems.length - 3} mata kuliah lainnya (Lihat Detail)
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-800 leading-snug">
                              <span className="font-bold text-slate-900">{item.kodeMatkul}</span>{' '}
                              <span className="text-slate-600">
                                &ndash; {String(item.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                              </span>{' '}
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">({item.sks} SKS)</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 max-w-[160px]">
                          <div className="font-semibold text-emerald-700 inline-flex items-center gap-1 leading-snug">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Disetujui Program Studi</span>
                          </div>
                          {item.catatanProdi && (
                            <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">{item.catatanProdi}</div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openDetailModal(item)}
                            title="Lihat Detail Pengajuan"
                            className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#002B49] transition active:scale-95"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Arsip Pengajuan */}
      {activeTab === 'arsip' && (
        <div className="space-y-4">
          <div className="bg-slate-100/90 border border-slate-200/90 text-slate-800 rounded-2xl p-4 flex items-start gap-3 shadow-2xs">
            <Archive className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-sm text-slate-900">Arsip Pengajuan</p>
              <p className="mt-0.5 text-slate-600">
                Daftar pengajuan yang telah selesai diproses atau diarsipkan. Pengajuan yang berada di arsip tetap tercatat pada riwayat pengajuan mahasiswa.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            {/* Filters Bar */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col md:flex-row items-center justify-between gap-3 bg-slate-50/50">
              <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari arsip NIM, Nama, Kode MK, No Pengajuan..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setPage(1)
                    }}
                    className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy"
                  />
                </div>

                {/* Filter Prodi */}
                <select
                  value={selectedProdi}
                  onChange={(e) => {
                    setSelectedProdi(e.target.value)
                    setPage(1)
                  }}
                  className="px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy"
                >
                  <option value="ALL">Semua Program Studi</option>
                  {PRODI_OPTIONS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>

                {/* Filter Status */}
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value)
                    setPage(1)
                  }}
                  className="px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ut-navy/20 focus:border-ut-navy"
                >
                  <option value="ALL">Semua Status Arsip</option>
                  <option value="DISETUJUI_AKADEMIK">Disetujui Akademik (Selesai)</option>
                  <option value="DITOLAK_PRODI">Ditolak Prodi</option>
                  <option value="DITOLAK_AKADEMIK">Ditolak Akademik</option>
                </select>
              </div>

              <button
                onClick={() => fetchData(true)}
                className="self-end sm:self-auto p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                title="Refresh Data Arsip"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Bulk Action Bar (Tab Arsip) */}
            {selectedIds.length > 0 && (() => {
              const selectedArsipIds = items.filter((it) => selectedIds.includes(it.id)).map((it) => it.id)
              if (selectedArsipIds.length === 0) return null
              return (
                <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-slate-800 flex items-center gap-2">
                    <span>{selectedArsipIds.length} pengajuan arsip dipilih</span>
                    <button type="button" onClick={() => setSelectedIds([])} className="text-[11px] text-blue-700 hover:underline font-medium">
                      Batal Pilih
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBatchRestoreSelectedConfirm(selectedArsipIds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-2xs transition"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>Pulihkan Terpilih ({selectedArsipIds.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBatchDeleteSelectedConfirm(selectedArsipIds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-2xs transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Permanen ({selectedArsipIds.length})</span>
                    </button>
                  </div>
                </div>
              )
            })()}

            {/* Table Arsip */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/80 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="pl-4 pr-2 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={isAllVisibleSelected(items)}
                        onChange={() => toggleSelectAll(items)}
                        className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                        aria-label="Pilih semua arsip"
                      />
                    </th>
                    <th className="px-3 py-3">No. Pengajuan</th>
                    <th className="px-3 py-3">Mahasiswa</th>
                    <th className="px-3 py-3">Program Studi</th>
                    <th className="px-3 py-3">Mata Kuliah</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Tanggal Arsip</th>
                    <th className="px-3 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-12 text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-ut-navy" />
                        <span>Memuat data arsip pengajuan...</span>
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-12 text-slate-400">
                        <Archive className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                        <p className="font-semibold text-slate-600">Belum ada pengajuan di dalam arsip</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Pengajuan yang sudah berstatus selesai atau ditolak dapat dipindahkan ke menu ini agar daftar aktif lebih rapi.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => {
                      const st = STATUS_MAP[item.status] || {
                        label: item.status,
                        badgeBg: 'bg-slate-50 text-slate-700 border-slate-200',
                      }
                      const isChecked = selectedIds.includes(item.id)
                      const subItems: any[] = Array.isArray(item.items) && item.items.length > 0 ? item.items : []

                      return (
                        <tr key={item.id} className={`transition ${isChecked ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'}`}>
                          <td className="pl-4 pr-2 py-3">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectId(item.id)}
                              className="w-4 h-4 rounded text-ut-navy focus:ring-ut-navy/20 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-3 font-bold text-slate-900 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-ut-blue shrink-0" />
                              <span>{item.nomorPengajuan}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-slate-900 leading-snug">{cleanStudentName(item.namaMahasiswa)}</div>
                            <div className="text-[11px] text-slate-500">NIM: {item.nim}</div>
                          </td>
                          <td className="px-3 py-3">
                            <span className="font-semibold text-slate-800 leading-snug block">
                              {getProdiNameByCode(item.prodiCode)}
                            </span>
                          </td>
                          <td className="px-3 py-3 max-w-[250px]">
                            {subItems.length > 0 ? (
                              <div className="space-y-1">
                                {subItems.slice(0, 3).map((it: any) => (
                                  <div key={it.id} className="text-slate-800 leading-snug">
                                    <span className="font-bold text-slate-900">{it.kodeMatkul}</span>{' '}
                                    <span className="text-slate-600">
                                      &ndash; {String(it.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                                    </span>{' '}
                                    <span className="text-[11px] text-slate-400 whitespace-nowrap">({it.sks} SKS)</span>
                                  </div>
                                ))}
                                {subItems.length > 3 && (
                                  <button
                                    type="button"
                                    onClick={() => openDetailModal(item)}
                                    className="text-[11px] font-semibold text-blue-700 hover:underline pt-0.5 inline-block"
                                  >
                                    +{subItems.length - 3} mata kuliah lainnya (Lihat Detail)
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="text-slate-800 leading-snug">
                                <span className="font-bold text-slate-900">{item.kodeMatkul}</span>{' '}
                                <span className="text-slate-600">
                                  &ndash; {String(item.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}
                                </span>{' '}
                                <span className="text-[11px] text-slate-400 whitespace-nowrap">({item.sks} SKS)</span>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 max-w-[140px]">
                            <span
                              className={`inline-flex items-start gap-1.5 text-xs font-semibold leading-snug ${
                                item.status.includes('DITOLAK')
                                  ? 'text-rose-700'
                                  : item.status === 'DISETUJUI_AKADEMIK' || item.status === 'DISETUJUI_PRODI'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {item.status.includes('DITOLAK') ? (
                                <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              ) : item.status === 'DISETUJUI_AKADEMIK' || item.status === 'DISETUJUI_PRODI' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              )}
                              <span>{st.label}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3 text-slate-600 max-w-[145px]">
                            <div className="inline-flex items-start gap-1.5 leading-snug">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span>{formatWIBDate(item.archivedAt || item.updatedAt)}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => openDetailModal(item)}
                                title="Lihat Detail Pengajuan"
                                className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#002B49] transition active:scale-95"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleRestoreConfirm(item)}
                                className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition active:scale-95"
                                title="Pulihkan ke daftar aktif"
                              >
                                <ArchiveRestore className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteArchivedConfirm(item)}
                                className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition active:scale-95"
                                title="Hapus permanen dari arsip"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={page}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>
      )}

      {/* Tab: Pengaturan Periode & Master MK */}
      {activeTab === 'periode-master' && (
        <div className="space-y-6">
          {/* Section 1: Daftar Periode & Timeline */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-base">Pengaturan Periode Pengguguran</h3>
                <p className="text-xs text-slate-500">
                  Atur jadwal pembukaan pengajuan mahasiswa, verifikasi Program Studi, dan keputusan Bagian Akademik (WIB).
                </p>
              </div>

              {currentUserRole === 'superadmin' && (
                <button
                  onClick={() => {
                    setEditingPeriodeId(null)
                    setPeriodeForm({
                      nama: `Periode Pengguguran Semester 2026.2`,
                      tahunAkademik: '2026/2027 Genap',
                      semester: '20262',
                      pengajuanStart: '2026-12-01T08:00',
                      pengajuanEnd: '2026-12-10T23:59',
                      verifikasiProdiStart: '2026-12-11T08:00',
                      verifikasiProdiEnd: '2026-12-18T23:59',
                      keputusanAkademikStart: '2026-12-19T08:00',
                      keputusanAkademikEnd: '2026-12-25T23:59',
                      pengumumanStart: '2026-12-01T08:00',
                      pengumumanDate: '2026-12-25T23:59',
                      keterangan: 'Jadwal resmi pengguguran mata kuliah semester genap.',
                      isActive: false,
                    })
                    setShowPeriodeModal(true)
                  }}
                  className="h-9 inline-flex items-center gap-2 px-4 rounded-xl bg-ut-navy hover:bg-ut-navy/90 text-white text-xs font-semibold shadow-xs transition whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Tambah Periode Baru</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[700px]">
                <thead className="bg-slate-50/80 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Nama Periode</th>
                    <th className="px-4 py-3">Semester</th>
                    <th className="px-4 py-3">Tahap Pengajuan</th>
                    <th className="px-4 py-3">Verifikasi Prodi</th>
                    <th className="px-4 py-3">Keputusan Akademik</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allPeriodes.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-bold text-slate-900">{p.nama}</td>
                      <td className="px-4 py-3 text-slate-600">{p.semester}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatWIBDateShort(p.pengajuanStart)} s/d {formatWIBDateShort(p.pengajuanEnd)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatWIBDateShort(p.verifikasiProdiStart)} s/d {formatWIBDateShort(p.verifikasiProdiEnd)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatWIBDateShort(p.keputusanAkademikStart)} s/d {formatWIBDateShort(p.keputusanAkademikEnd)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {p.isActive ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aktif</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Nonaktif</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {currentUserRole === 'superadmin' && (
                          <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                            <button
                              onClick={() => {
                                const toLocalInput = (val?: string | null) =>
                                  val ? new Date(new Date(val).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16) : ''
                                setEditingPeriodeId(p.id)
                                setPeriodeForm({
                                  nama: p.nama,
                                  tahunAkademik: p.tahunAkademik,
                                  semester: p.semester,
                                  pengajuanStart: toLocalInput(p.pengajuanStart),
                                  pengajuanEnd: toLocalInput(p.pengajuanEnd),
                                  verifikasiProdiStart: toLocalInput(p.verifikasiProdiStart),
                                  verifikasiProdiEnd: toLocalInput(p.verifikasiProdiEnd),
                                  keputusanAkademikStart: toLocalInput(p.keputusanAkademikStart),
                                  keputusanAkademikEnd: toLocalInput(p.keputusanAkademikEnd),
                                  pengumumanStart: toLocalInput(p.pengajuanStart),
                                  pengumumanDate: toLocalInput(p.pengumumanDate || p.keputusanAkademikEnd),
                                  keterangan: p.keterangan || '',
                                  isActive: p.isActive,
                                })
                                setShowPeriodeModal(true)
                              }}
                              className="h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition active:scale-95"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Edit Tanggal</span>
                            </button>
                            {!p.isActive && (
                              <button
                                onClick={async () => {
                                  const res = await fetch(`/api/akademik/pengguguran/periode/${p.id}`, {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ isActive: true }),
                                  })
                                  if (res.ok) {
                                    showToast(`Periode "${p.nama}" diaktifkan.`, 'success')
                                    fetchPeriodes()
                                    pengguguranTabCache.clear()
                                    fetchData(true)
                                  }
                                }}
                                className="h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition active:scale-95"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Aktifkan</span>
                              </button>
                            )}
                            <button
                              onClick={() => {
                                const defaultDate = p.pengajuanEnd
                                  ? new Date(new Date(p.pengajuanEnd).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16)
                                  : '2026-12-31T23:59'
                                setExtendModal({
                                  open: true,
                                  period: p,
                                  newEnd: defaultDate,
                                  reason: '',
                                  submitting: false,
                                })
                              }}
                              className="h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition active:scale-95"
                            >
                              <Clock className="w-3.5 h-3.5 text-slate-500" />
                              <span>Perpanjang</span>
                            </button>
                            <button
                              onClick={() =>
                                setDeletePeriodeModal({
                                  open: true,
                                  period: p,
                                  submitting: false,
                                })
                              }
                              className="h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition active:scale-95"
                              title="Hapus Periode"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 1.5: Ketentuan SKS & Batas IPK per Program Studi */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Ketentuan Minimal SKS &amp; Batas IPK per Program Studi</h3>
              <p className="text-xs text-slate-500">
                Atur syarat minimal SKS tempuh dan batas kelulusan IPK (default 3.00) untuk masing-masing Program Studi.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[650px]">
                <thead className="bg-slate-50/80 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5">Program Studi</th>
                    <th className="px-4 py-2.5">Minimal SKS</th>
                    <th className="px-4 py-2.5">Batas IPK</th>
                    <th className="px-4 py-2.5">Batas Semester (IPK)</th>
                    <th className="px-4 py-2.5 text-center">Simpan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {prodiPolicies.map((pol) => (
                    <tr key={pol.prodiCode} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-2.5 font-bold text-slate-800">
                        {pol.prodiName}
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={pol.minSks}
                          onChange={(e) =>
                            setProdiPolicies((prev) =>
                              prev.map((x) =>
                                x.prodiCode === pol.prodiCode ? { ...x, minSks: parseInt(e.target.value, 10) || 0 } : x
                              )
                            )
                          }
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          step="0.05"
                          min={0}
                          max={4}
                          value={pol.minIpk}
                          onChange={(e) =>
                            setProdiPolicies((prev) =>
                              prev.map((x) =>
                                x.prodiCode === pol.prodiCode ? { ...x, minIpk: parseFloat(e.target.value) || 0 } : x
                              )
                            )
                          }
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min={1}
                          max={14}
                          value={pol.maxSemIpk}
                          onChange={(e) =>
                            setProdiPolicies((prev) =>
                              prev.map((x) =>
                                x.prodiCode === pol.prodiCode ? { ...x, maxSemIpk: parseInt(e.target.value, 10) || 7 } : x
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleSaveProdiPolicy(pol)}
                          disabled={savingPolicyCode === pol.prodiCode}
                          className="h-8 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition active:scale-95"
                        >
                          {savingPolicyCode === pol.prodiCode ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Simpan</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 2: Daftar Kategori Mata Kuliah */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Daftar Kategori Mata Kuliah</h3>
                <p className="text-xs text-slate-500">
                  Kelola ketetapan kategori mata kuliah. Mata kuliah <strong>Inti</strong> dan <strong>Dikecualikan</strong> tidak dapat diajukan untuk pengguguran.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Cari kode atau nama mata kuliah..."
                  value={courseSearch}
                  onChange={(e) => {
                    setCourseSearch(e.target.value)
                    fetchCourses(undefined, e.target.value)
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-xs text-left min-w-[650px]">
                <thead className="bg-slate-50/80 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200 sticky top-0 bg-slate-50">
                  <tr>
                    <th className="px-4 py-2.5">Kode</th>
                    <th className="px-4 py-2.5">Nama Mata Kuliah</th>
                    <th className="px-4 py-2.5">SKS</th>
                    <th className="px-4 py-2.5">Program Studi</th>
                    <th className="px-4 py-2.5">Kategori</th>
                    {canManagePeriode && <th className="px-4 py-2.5 text-center">Tindakan</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mataKuliahList.slice(0, 30).map((mk) => (
                    <tr key={mk.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-2.5 font-bold text-slate-900 whitespace-nowrap">{mk.kodeMatkul}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{mk.namaMatkul}</td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{mk.sks} SKS</td>
                      <td className="px-4 py-2.5 text-slate-700 font-medium">{getProdiNameByCode(mk.prodiCode)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {mk.kategori === 'INTI' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Inti</span>
                          </span>
                        ) : mk.canDrop === false ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Dikecualikan</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Non-Inti</span>
                          </span>
                        )}
                      </td>
                      {canManagePeriode && (
                        <td className="px-4 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                            <button
                              onClick={() =>
                                setMkConfirmModal({
                                  open: true,
                                  course: mk,
                                  action: 'kategori',
                                  submitting: false,
                                })
                              }
                              title={`Ubah kategori menjadi ${mk.kategori === 'INTI' ? 'Non-Inti' : 'Inti'}`}
                              className="h-8 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition active:scale-95"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                              <span>{mk.kategori === 'INTI' ? 'Non-Inti' : 'Inti'}</span>
                            </button>
                            {mk.kategori === 'NON_INTI' && (
                              <button
                                onClick={() =>
                                  setMkConfirmModal({
                                    open: true,
                                    course: mk,
                                    action: 'canDrop',
                                    submitting: false,
                                  })
                                }
                                title={
                                  mk.canDrop === false
                                    ? 'Izinkan mata kuliah ini diajukan untuk pengguguran'
                                    : 'Kecualikan mata kuliah ini dari pengajuan pengguguran'
                                }
                                className={`h-8 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition active:scale-95 ${
                                  mk.canDrop === false
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                }`}
                              >
                                {mk.canDrop === false ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Lock className="w-3.5 h-3.5" />
                                )}
                                <span>{mk.canDrop === false ? 'Izinkan' : 'Kecualikan'}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-400 italic">
              Menampilkan {Math.min(30, mataKuliahList.length)} dari {mataKuliahList.length} mata kuliah. Gunakan pencarian untuk mencari mata kuliah spesifik.
            </p>
          </div>
        </div>
      )}

      {/* MODAL 2: Detail Pengajuan (createPortal document.body) */}
      {mounted && showDetailModal && selectedItem && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowDetailModal(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 my-auto max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#002B49]">
                  No. {selectedItem.nomorPengajuan}
                </div>
                <h3 className="font-bold text-slate-900 text-base leading-snug mt-0.5 truncate">
                  Detail Pengajuan Pengguguran
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
              {/* Status Arsip Banner */}
              {selectedItem.isArchived && (
                <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 text-xs flex items-center justify-between shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <Archive className="w-4 h-4 text-slate-600 shrink-0" />
                    <div>
                      <span className="font-bold text-slate-900">Pengajuan Ini Berada di Menu Arsip</span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Diarsipkan pada {formatWIBDate(selectedItem.archivedAt || selectedItem.updatedAt)}
                        {selectedItem.archivedByName ? ` oleh ${selectedItem.archivedByName}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-300 text-[10px] font-bold text-slate-700 shrink-0">
                    Diarsipkan
                  </span>
                </div>
              )}

              {/* Visual Progress Stepper */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
                  Alur Tahapan Persetujuan
                </p>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  {/* Step 1: Submit */}
                  <div className="space-y-1">
                    <div className="w-8 h-8 mx-auto rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                      <Check className="w-4 h-4" />
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">Pengajuan</div>
                    <div className="text-[10px] text-slate-400">Terkirim</div>
                  </div>

                  {/* Step 2: Prodi */}
                  <div className="space-y-1">
                    <div
                      className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center font-bold text-xs shadow-sm ${
                        selectedItem.status === 'MENUNGGU_VERIFIKASI_PRODI'
                          ? 'bg-amber-500 text-white animate-pulse'
                          : selectedItem.status === 'DITOLAK_PRODI'
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {selectedItem.status === 'DITOLAK_PRODI' ? (
                        <X className="w-4 h-4" />
                      ) : selectedItem.status === 'MENUNGGU_VERIFIKASI_PRODI' ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">Verifikasi Prodi</div>
                    <div className="text-[10px] text-slate-500">
                      {selectedItem.status === 'MENUNGGU_VERIFIKASI_PRODI'
                        ? 'Menunggu'
                        : selectedItem.status === 'DITOLAK_PRODI'
                        ? 'Ditolak Prodi'
                        : 'Disetujui'}
                    </div>
                  </div>

                  {/* Step 3: Akademik */}
                  <div className="space-y-1">
                    <div
                      className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center font-bold text-xs shadow-sm ${
                        selectedItem.status === 'DISETUJUI_PRODI'
                          ? 'bg-blue-600 text-white animate-pulse'
                          : selectedItem.status === 'DISETUJUI_AKADEMIK'
                          ? 'bg-emerald-600 text-white'
                          : selectedItem.status === 'DITOLAK_AKADEMIK'
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200 text-slate-400'
                      }`}
                    >
                      {selectedItem.status === 'DISETUJUI_AKADEMIK' ? (
                        <Check className="w-4 h-4" />
                      ) : selectedItem.status === 'DITOLAK_AKADEMIK' ? (
                        <X className="w-4 h-4" />
                      ) : selectedItem.status === 'DISETUJUI_PRODI' ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        <span className="text-xs">3</span>
                      )}
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">Keputusan Akademik</div>
                    <div className="text-[10px] text-slate-500">
                      {selectedItem.status === 'DISETUJUI_AKADEMIK'
                        ? 'Disetujui'
                        : selectedItem.status === 'DITOLAK_AKADEMIK'
                        ? 'Ditolak'
                        : selectedItem.status === 'DISETUJUI_PRODI'
                        ? 'Menunggu'
                        : '-'}
                    </div>
                  </div>

                  {/* Step 4: Selesai */}
                  <div className="space-y-1">
                    <div
                      className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center font-bold text-xs shadow-sm ${
                        selectedItem.status === 'DISETUJUI_AKADEMIK'
                          ? 'bg-emerald-600 text-white'
                          : selectedItem.status.includes('DITOLAK')
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200 text-slate-400'
                      }`}
                    >
                      {selectedItem.status === 'DISETUJUI_AKADEMIK' ? (
                        <Check className="w-4 h-4" />
                      ) : selectedItem.status.includes('DITOLAK') ? (
                        <X className="w-4 h-4" />
                      ) : (
                        <span className="text-xs">4</span>
                      )}
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">Hasil Akhir</div>
                    <div className="text-[10px] text-slate-500">
                      {selectedItem.status === 'DISETUJUI_AKADEMIK'
                        ? 'Selesai (Gugur)'
                        : selectedItem.status.includes('DITOLAK')
                        ? 'Selesai (Ditolak)'
                        : 'Dalam Proses'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2-Column Content Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column: Daftar Mata Kuliah & Alasan */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Daftar Mata Kuliah */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">
                        Daftar Mata Kuliah ({Array.isArray(selectedItem.items) && selectedItem.items.length > 0 ? selectedItem.items.length : 1} Mata Kuliah &bull; {selectedItem.sks} SKS)
                      </p>
                    </div>

                    {Array.isArray(selectedItem.items) && selectedItem.items.length > 0 ? (
                      <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 text-xs overflow-hidden">
                        {selectedItem.items.map((it: any) => {
                          const itSt = STATUS_MAP[it.status] || { label: it.status, badgeBg: 'bg-slate-50 text-slate-700' }
                          const isRej = it.status === 'DITOLAK_PRODI' || it.status === 'DITOLAK_AKADEMIK'
                          const isApp = it.status === 'DISETUJUI_AKADEMIK' || it.status === 'DISETUJUI_PRODI'
                          const canProdiItem = !selectedItem.isArchived && canVerifyProdi && it.status === 'MENUNGGU_VERIFIKASI_PRODI'
                          const canAkademikItem = !selectedItem.isArchived && canDecideAkademik && it.status === 'DISETUJUI_PRODI'
                          const canRevertProdiItem =
                            canVerifyProdi && (it.status === 'DISETUJUI_PRODI' || it.status === 'DITOLAK_PRODI')
                          const canRevertAkademikItem =
                            canDecideAkademik && (it.status === 'DISETUJUI_AKADEMIK' || it.status === 'DITOLAK_AKADEMIK')
                          return (
                            <div key={it.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900">
                                  {it.kodeMatkul} &ndash; {String(it.namaMatkul || '').replace(/\s*\([^)]*\)/g, '').trim()}{' '}
                                  <span className="font-normal text-slate-500">({it.sks} SKS)</span>
                                </div>
                                {(it.catatanProdi || it.catatanAkademik) && (
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    Catatan: {it.catatanAkademik || it.catatanProdi}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                    isRej ? 'text-rose-700' : isApp ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {isRej ? (
                                    <XCircle className="w-3.5 h-3.5" />
                                  ) : isApp ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5" />
                                  )}
                                  <span>{itSt.label}</span>
                                </span>
                                {(canProdiItem || canAkademikItem) && (
                                  <div className="flex items-center gap-1 pl-2 border-l border-slate-200">
                                    <button
                                      type="button"
                                      onClick={() => openActionDialog(selectedItem, canProdiItem ? 'PRODI' : 'AKADEMIK', 'SETUJU', it.id)}
                                      title={`Setujui ${it.kodeMatkul}`}
                                      className="h-7 inline-flex items-center gap-1 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Setujui</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openActionDialog(selectedItem, canProdiItem ? 'PRODI' : 'AKADEMIK', 'TOLAK', it.id)}
                                      title={`Tolak ${it.kodeMatkul}`}
                                      className="h-7 inline-flex items-center gap-1 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Tolak</span>
                                    </button>
                                  </div>
                                )}
                                {(canRevertAkademikItem || canRevertProdiItem) && (
                                  <div className="flex items-center pl-2 border-l border-slate-200">
                                    <button
                                      type="button"
                                      disabled={actionSubmitting}
                                      onClick={() =>
                                        handleRevertDecision(
                                          selectedItem,
                                          canRevertAkademikItem ? 'AKADEMIK' : 'PRODI',
                                          it.id
                                        )
                                      }
                                      title="Batalkan keputusan (jika salah klik)"
                                      className="h-7 inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition disabled:opacity-50"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Batalkan</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="p-3.5 border border-slate-200 rounded-2xl text-xs font-bold text-slate-900">
                        {selectedItem.kodeMatkul} &ndash; {selectedItem.namaMatkul} <span className="font-normal text-slate-500">({selectedItem.sks} SKS)</span>
                      </div>
                    )}
                  </div>

                  {/* Alasan Pengguguran */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    <span className="font-bold text-slate-600 uppercase tracking-wider text-[11px] block">
                      Alasan Pengguguran
                    </span>
                    <p className="text-slate-800 leading-relaxed">{selectedItem.alasan}</p>
                    <div className="text-[11px] text-slate-400 pt-1">
                      Diajukan pada {formatWIBDate(selectedItem.createdAt)}
                    </div>
                  </div>
                </div>

                {/* Right Column: Identitas Mahasiswa & Dokumen */}
                <div className="lg:col-span-5 space-y-4">
                  {/* Data Mahasiswa & Prodi */}
                  <div className="p-4 rounded-2xl border border-slate-200 space-y-2.5 text-xs">
                    <p className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">Identitas Mahasiswa</p>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Nama Mahasiswa</span>
                      <span className="font-bold text-slate-900 text-sm">{cleanStudentName(selectedItem.namaMahasiswa)}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-400 block text-[11px]">NIM</span>
                        <span className="font-semibold text-slate-800">{selectedItem.nim}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Program Studi</span>
                        <span className="font-semibold text-slate-800">{selectedItem.prodiName}</span>
                      </div>
                    </div>
                  </div>

                  {/* Dokumen Pengajuan & Berkas Pendukung */}
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 text-xs space-y-3">
                    <p className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">Dokumen Pengajuan</p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSuratModal(true)}
                        className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl bg-ut-navy text-white font-semibold hover:bg-ut-navy/90 transition whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Lihat Surat Permohonan</span>
                      </button>
                      {selectedItem.suratPermohonanUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => openPdfDataUrl(selectedItem.suratPermohonanUrl!)}
                            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 transition whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Buka PDF</span>
                          </button>
                          <a
                            href={selectedItem.suratPermohonanUrl}
                            download={selectedItem.suratPermohonanNama || `surat-${selectedItem.nim}.pdf`}
                            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 transition whitespace-nowrap"
                          >
                            <span>Unduh</span>
                          </a>
                        </>
                      )}
                    </div>

                    {(selectedItem.lampiranUrl || selectedItem.lampiranNama) && (
                      <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                        <span className="font-semibold text-slate-700 block">Berkas Pendukung Tambahan</span>
                        {selectedItem.lampiranUrl ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openPdfDataUrl(selectedItem.lampiranUrl!)}
                              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-xl bg-ut-navy text-white font-semibold hover:bg-ut-navy/90 transition whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Buka PDF</span>
                            </button>
                            <a
                              href={selectedItem.lampiranUrl}
                              download={selectedItem.lampiranNama || `lampiran-${selectedItem.nim}.pdf`}
                              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 transition whitespace-nowrap"
                            >
                              <span>Unduh ({selectedItem.lampiranNama || 'Lampiran.pdf'})</span>
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-600">{selectedItem.lampiranNama}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Riwayat Keputusan Prodi */}
              {selectedItem.verifikasiProdiAt && (
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-blue-900">Keputusan Program Studi:</span>
                    <span className="text-blue-700">{selectedItem.status.includes('DITOLAK_PRODI') ? 'DITOLAK' : 'DISETUJUI'}</span>
                  </div>
                  <p className="text-slate-700">
                    <strong>Catatan:</strong> {selectedItem.catatanProdi || 'Tidak ada catatan khusus.'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Diverifikasi oleh: {selectedItem.verifikatorProdiName} ({formatWIBDate(selectedItem.verifikasiProdiAt)})
                  </p>
                </div>
              )}

              {/* Riwayat Keputusan Akademik */}
              {selectedItem.keputusanAkademikAt && (
                <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/50 text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-purple-900">Keputusan Akhir Bagian Akademik:</span>
                    <span className="text-purple-700">{selectedItem.status.includes('DITOLAK') ? 'DITOLAK' : 'DISETUJUI'}</span>
                  </div>
                  <p className="text-slate-700">
                    <strong>Catatan:</strong> {selectedItem.catatanAkademik || 'Tidak ada catatan khusus.'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Diputuskan oleh: {selectedItem.keputusanAkademikName} ({formatWIBDate(selectedItem.keputusanAkademikAt)})
                  </p>
                </div>
              )}

              {/* Audit Log Timeline */}
              {selectedItem.riwayat && selectedItem.riwayat.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Riwayat Perubahan Status
                  </p>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                    {selectedItem.riwayat.map((r: any, idx: number) => (
                      <div key={idx} className="p-3 flex items-start justify-between">
                        <div>
                          <span className="font-bold text-slate-800">{r.actorName}</span>{' '}
                          <span className="text-slate-500">({r.actorRole}):</span>{' '}
                          <span className="text-slate-700">{r.catatan}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 ml-2">{formatWIBDate(r.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                {!selectedItem.isArchived && canVerifyProdi && selectedItem.status === 'MENUNGGU_VERIFIKASI_PRODI' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openActionDialog(selectedItem, 'PRODI', 'SETUJU')}
                      className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Setujui (Prodi)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openActionDialog(selectedItem, 'PRODI', 'TOLAK')}
                      className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak (Prodi)</span>
                    </button>
                  </>
                )}
                {!selectedItem.isArchived && canDecideAkademik && selectedItem.status === 'DISETUJUI_PRODI' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openActionDialog(selectedItem, 'AKADEMIK', 'SETUJU')}
                      className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Setujui (Akademik)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openActionDialog(selectedItem, 'AKADEMIK', 'TOLAK')}
                      className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak (Akademik)</span>
                    </button>
                  </>
                )}
              </div>
              <button
                onClick={() => setShowDetailModal(false)}
                className="h-9 px-5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition ml-auto"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 3: Dialog Konfirmasi Aksi (Setujui / Tolak oleh Prodi atau Akademik) */}
      {mounted && showActionModal && selectedItem && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[9999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!actionSubmitting) setShowActionModal(false)
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-200 my-auto max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
              <h3 className="font-bold text-slate-900 text-base">
                {actionType === 'PRODI' ? 'Verifikasi Program Studi' : 'Keputusan Bagian Akademik'}
              </h3>
              <button
                onClick={() => setShowActionModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900 text-sm">{cleanStudentName(selectedItem.namaMahasiswa)}</div>
                <div className="text-slate-600">NIM: {selectedItem.nim} &bull; {getProdiNameByCode(selectedItem.prodiCode)}</div>
                <div className="text-slate-700 font-medium">
                  No. Pengajuan: <span className="font-bold">{selectedItem.nomorPengajuan}</span>
                </div>
              </div>

              {(() => {
                const targetStatus = actionType === 'PRODI' ? 'MENUNGGU_VERIFIKASI_PRODI' : 'DISETUJUI_PRODI'
                const subItems = Array.isArray(selectedItem.items)
                  ? selectedItem.items.filter((it) => it.status === targetStatus && itemDecisions[it.id] !== undefined)
                  : []

                if (subItems.length > 0) {
                  return (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-slate-700">Keputusan Mata Kuliah ({subItems.length} MK) *</label>
                        {subItems.length > 1 && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const next: Record<string, { keputusan: 'SETUJU' | 'TOLAK'; catatan: string }> = {}
                                for (const it of subItems) next[it.id] = { keputusan: 'SETUJU', catatan: itemDecisions[it.id]?.catatan || '' }
                                setItemDecisions(next)
                              }}
                              className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100"
                            >
                              Setujui Semua
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next: Record<string, { keputusan: 'SETUJU' | 'TOLAK'; catatan: string }> = {}
                                for (const it of subItems) next[it.id] = { keputusan: 'TOLAK', catatan: itemDecisions[it.id]?.catatan || '' }
                                setItemDecisions(next)
                              }}
                              className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold hover:bg-rose-100"
                            >
                              Tolak Semua
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {subItems.map((it: any) => {
                          const dec = itemDecisions[it.id] || { keputusan: actionDecision, catatan: '' }
                          return (
                            <div key={it.id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <span className="font-mono font-bold text-slate-900">{it.kodeMatkul}</span> &ndash;{' '}
                                  <span className="font-semibold text-slate-700">{it.namaMatkul}</span>{' '}
                                  <span className="text-slate-400">({it.sks} SKS)</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setItemDecisions((prev) => ({
                                        ...prev,
                                        [it.id]: { ...dec, keputusan: 'SETUJU' },
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                                      dec.keputusan === 'SETUJU'
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setItemDecisions((prev) => ({
                                        ...prev,
                                        [it.id]: { ...dec, keputusan: 'TOLAK' },
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                                      dec.keputusan === 'TOLAK'
                                        ? 'bg-rose-600 border-rose-600 text-white'
                                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    Tolak
                                  </button>
                                </div>
                              </div>
                              {dec.keputusan === 'TOLAK' && (
                                <input
                                  type="text"
                                  placeholder={`Alasan penolakan untuk ${it.kodeMatkul} (wajib, min. 5 karakter)...`}
                                  value={dec.catatan}
                                  onChange={(e) =>
                                    setItemDecisions((prev) => ({
                                      ...prev,
                                      [it.id]: { ...dec, catatan: e.target.value },
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50/40 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                                />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                }

                return (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">Tindakan Keputusan *</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setActionDecision('SETUJU')}
                        className={`p-3 rounded-xl border flex items-center justify-center gap-2 font-bold transition ${
                          actionDecision === 'SETUJU'
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Setujui</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionDecision('TOLAK')}
                        className={`p-3 rounded-xl border flex items-center justify-center gap-2 font-bold transition ${
                          actionDecision === 'TOLAK'
                            ? 'bg-rose-50 border-rose-500 text-rose-800 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <X className="w-4 h-4 text-rose-600" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                )
              })()}

              {/* Catatan / Alasan Umum */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan Umum {(Array.isArray(selectedItem.items) && selectedItem.items.length > 0) || actionDecision !== 'TOLAK' ? '(Opsional)' : '(Wajib jika ditolak) *'}
                </label>
                <textarea
                  rows={2}
                  placeholder="Tambahkan catatan umum jika diperlukan..."
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowActionModal(false)}
                  disabled={actionSubmitting}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleActionSubmit}
                  disabled={actionSubmitting}
                  className={`px-5 py-2 rounded-xl font-semibold text-white shadow-xs flex items-center gap-1.5 ${
                    actionDecision === 'SETUJU' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {actionSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Keputusan</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 4: Tambah / Edit Periode (createPortal document.body) */}
      {mounted && showPeriodeModal && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowPeriodeModal(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 my-auto animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <h3 className="font-bold text-slate-900 text-base">
                {editingPeriodeId ? 'Edit Jadwal & Detail Periode Pengguguran' : 'Tambah Periode Pengguguran Baru'}
              </h3>
              <button
                onClick={() => setShowPeriodeModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                try {
                  const url = editingPeriodeId
                    ? `/api/akademik/pengguguran/periode/${editingPeriodeId}`
                    : '/api/akademik/pengguguran/periode'
                  const method = editingPeriodeId ? 'PATCH' : 'POST'
                  const payload = {
                    ...periodeForm,
                    pengumumanDate: periodeForm.pengumumanDate || periodeForm.keputusanAkademikEnd,
                  }
                  const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                  })
                  const json = await res.json()
                  if (json.success) {
                    showToast(
                      editingPeriodeId ? 'Tanggal dan detail periode berhasil diperbarui.' : 'Periode baru berhasil dibuat dan disimpan.',
                      'success'
                    )
                    setShowPeriodeModal(false)
                    setEditingPeriodeId(null)
                    fetchPeriodes()
                    pengguguranTabCache.clear()
                    fetchData(true)
                  } else {
                    showToast(json.error || 'Gagal menyimpan periode.', 'error')
                  }
                } catch {
                  showToast('Gagal menghubungi server.', 'error')
                }
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Periode</label>
                <input
                  type="text"
                  required
                  value={periodeForm.nama}
                  onChange={(e) => setPeriodeForm({ ...periodeForm, nama: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Akademik</label>
                  <input
                    type="text"
                    required
                    value={periodeForm.tahunAkademik}
                    onChange={(e) => setPeriodeForm({ ...periodeForm, tahunAkademik: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kode Semester</label>
                  <input
                    type="text"
                    required
                    value={periodeForm.semester}
                    onChange={(e) => setPeriodeForm({ ...periodeForm, semester: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mulai Pengajuan</label>
                  <input
                    type="datetime-local"
                    required
                    value={periodeForm.pengajuanStart}
                    onChange={(e) =>
                      setPeriodeForm({
                        ...periodeForm,
                        pengajuanStart: e.target.value,
                        pengumumanStart: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Batas Pengajuan</label>
                  <input
                    type="datetime-local"
                    required
                    value={periodeForm.pengajuanEnd}
                    onChange={(e) => setPeriodeForm({ ...periodeForm, pengajuanEnd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mulai Verifikasi Prodi</label>
                  <input
                    type="datetime-local"
                    required
                    value={periodeForm.verifikasiProdiStart}
                    onChange={(e) => setPeriodeForm({ ...periodeForm, verifikasiProdiStart: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Batas Verifikasi Prodi</label>
                  <input
                    type="datetime-local"
                    required
                    value={periodeForm.verifikasiProdiEnd}
                    onChange={(e) => setPeriodeForm({ ...periodeForm, verifikasiProdiEnd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mulai Keputusan Akademik</label>
                  <input
                    type="datetime-local"
                    required
                    value={periodeForm.keputusanAkademikStart}
                    onChange={(e) => setPeriodeForm({ ...periodeForm, keputusanAkademikStart: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Batas Keputusan Akademik</label>
                  <input
                    type="datetime-local"
                    required
                    value={periodeForm.keputusanAkademikEnd}
                    onChange={(e) =>
                      setPeriodeForm({
                        ...periodeForm,
                        keputusanAkademikEnd: e.target.value,
                        pengumumanDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Pengumuman Hasil
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <input
                      type="datetime-local"
                      value={periodeForm.pengumumanStart ?? periodeForm.pengajuanStart}
                      onChange={(e) => setPeriodeForm({ ...periodeForm, pengumumanStart: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                    />
                    <span className="text-slate-400 font-medium text-center">s/d</span>
                    <input
                      type="datetime-local"
                      value={periodeForm.pengumumanDate ?? periodeForm.keputusanAkademikEnd}
                      onChange={(e) => setPeriodeForm({ ...periodeForm, pengumumanDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPeriodeModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-ut-navy hover:bg-ut-navy/90 text-white font-semibold shadow-xs transition"
                >
                  Simpan Periode
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 5: Perpanjang Masa Pengajuan Periode (Pengganti prompt browser primitif) */}
      {mounted && extendModal.open && extendModal.period && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!extendModal.submitting) {
              setExtendModal({ open: false, period: null, newEnd: '', reason: '', submitting: false })
            }
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 my-auto animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-ut-navy" />
                <h3 className="font-bold text-slate-900 text-base">Perpanjang Periode</h3>
              </div>
              <button
                onClick={() => setExtendModal({ open: false, period: null, newEnd: '', reason: '', submitting: false })}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExtendSubmit} className="p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
                <div className="font-bold text-slate-900">{extendModal.period.nama}</div>
                <div className="text-[11px] text-slate-500">
                  Batas berakhir saat ini:{' '}
                  <span className="font-semibold text-slate-800">{formatWIBDate(extendModal.period.pengajuanEnd)}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Perpanjangan ini akan menyamakan tanggal berakhir seluruh tahapan (Pengajuan, Verifikasi Prodi, Keputusan Akademik, hingga Pengumuman Hasil).
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Batas Tanggal & Jam Berakhir Baru (WIB) *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={extendModal.newEnd}
                  onChange={(e) => setExtendModal((prev) => ({ ...prev, newEnd: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Alasan Resmi Perpanjangan *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Contoh: Perpanjangan masa pengajuan atas disposisi pimpinan fakultas..."
                  value={extendModal.reason}
                  onChange={(e) => setExtendModal((prev) => ({ ...prev, reason: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExtendModal({ open: false, period: null, newEnd: '', reason: '', submitting: false })}
                  disabled={extendModal.submitting}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={extendModal.submitting}
                  className="px-5 py-2 rounded-xl bg-ut-navy hover:bg-ut-navy/90 text-white font-semibold shadow-xs flex items-center gap-1.5 transition"
                >
                  {extendModal.submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Perpanjangan</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 6: Konfirmasi Arsip & Pulihkan (createPortal document.body) */}
      {mounted && archiveModal.open && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!archiveModal.submitting) {
              setArchiveModal({ open: false, item: null, isBatchAll: false, isRestore: false, submitting: false })
            }
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 my-auto animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl ${
                    archiveModal.isPermanentDelete
                      ? 'bg-rose-50 text-rose-700'
                      : archiveModal.isRestore
                      ? 'bg-blue-50 text-blue-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {archiveModal.isPermanentDelete ? (
                    <Trash2 className="w-5 h-5" />
                  ) : archiveModal.isRestore ? (
                    <ArchiveRestore className="w-5 h-5" />
                  ) : (
                    <Archive className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    {archiveModal.isPermanentDelete
                      ? 'Hapus Pengajuan Secara Permanen'
                      : archiveModal.isRestore
                      ? 'Pulihkan Pengajuan ke Daftar Aktif'
                      : archiveModal.isBatchAll
                      ? 'Pindahkan Semua Selesai/Ditolak ke Arsip'
                      : 'Pindahkan Pengajuan ke Menu Arsip'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {archiveModal.isPermanentDelete
                      ? 'Tindakan ini akan menghapus data secara permanen'
                      : archiveModal.isRestore
                      ? 'Kembalikan pengajuan ke daftar aktif'
                      : 'Pisahkan dari daftar pengajuan aktif'}
                  </p>
                </div>
              </div>
              <button
                onClick={() =>
                  setArchiveModal({ open: false, item: null, isBatchAll: false, isRestore: false, isPermanentDelete: false, submitting: false })
                }
                disabled={archiveModal.submitting}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs text-slate-600">
              {archiveModal.isPermanentDelete && archiveModal.item && (
                <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 text-rose-900 space-y-1">
                  <div className="font-bold font-mono text-xs">{archiveModal.item.nomorPengajuan}</div>
                  <div className="font-semibold">{cleanStudentName(archiveModal.item.namaMahasiswa)} (NIM: {archiveModal.item.nim})</div>
                  <div className="text-[11px] text-rose-700">
                    Mata Kuliah: {archiveModal.item.kodeMatkul} - {archiveModal.item.namaMatkul}
                  </div>
                </div>
              )}

              {archiveModal.isRestore && archiveModal.item && (
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 text-blue-900 space-y-1">
                  <div className="font-bold font-mono text-xs">{archiveModal.item.nomorPengajuan}</div>
                  <div className="font-semibold">{cleanStudentName(archiveModal.item.namaMahasiswa)} (NIM: {archiveModal.item.nim})</div>
                  <div className="text-[11px] text-blue-700">
                    Mata Kuliah: {archiveModal.item.kodeMatkul} - {archiveModal.item.namaMatkul}
                  </div>
                </div>
              )}

              {!archiveModal.isRestore && !archiveModal.isBatchAll && !archiveModal.isPermanentDelete && archiveModal.item && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 space-y-1">
                  <div className="font-bold font-mono text-xs text-ut-navy">{archiveModal.item.nomorPengajuan}</div>
                  <div className="font-semibold">{cleanStudentName(archiveModal.item.namaMahasiswa)} (NIM: {archiveModal.item.nim})</div>
                  <div className="text-[11px] text-slate-600">
                    Mata Kuliah: {archiveModal.item.kodeMatkul} - {archiveModal.item.namaMatkul}
                  </div>
                </div>
              )}

              {archiveModal.selectedBatchIds && archiveModal.selectedBatchIds.length > 0 && (
                <div className={`p-3.5 rounded-xl border space-y-1 ${
                  archiveModal.isPermanentDelete
                    ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                    : archiveModal.isRestore
                    ? 'bg-blue-50/80 border-blue-200 text-blue-900'
                    : 'bg-amber-50/80 border-amber-200 text-amber-900'
                }`}>
                  <p className="font-semibold">
                    {archiveModal.isPermanentDelete
                      ? `Anda akan menghapus permanen ${archiveModal.selectedBatchIds.length} pengajuan terpilih dari arsip.`
                      : archiveModal.isRestore
                      ? `Anda akan memulihkan ${archiveModal.selectedBatchIds.length} pengajuan terpilih ke daftar aktif.`
                      : `Anda akan memindahkan ${archiveModal.selectedBatchIds.length} pengajuan terpilih ke menu Arsip.`}
                  </p>
                </div>
              )}

              {archiveModal.isBatchAll && (
                <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 space-y-1">
                  <p className="font-semibold">
                    Aksi ini akan memindahkan seluruh pengajuan yang berstatus <strong>Disetujui Akhir (Selesai)</strong> maupun <strong>Ditolak</strong> ke menu Arsip.
                  </p>
                  <p className="text-[11px] text-amber-800">
                    Total pengajuan yang akan diarsipkan: <strong>{summary.disetujuiAkademik + summary.ditolak} pengajuan</strong>.
                  </p>
                </div>
              )}

              <p className="leading-relaxed text-slate-600">
                {archiveModal.isPermanentDelete ? (
                  'Pengajuan ini akan dihapus secara permanen dari arsip dan tidak dapat dipulihkan kembali.'
                ) : archiveModal.isRestore ? (
                  'Pengajuan ini akan dikembalikan ke daftar pengajuan aktif sesuai status terakhirnya.'
                ) : (
                  <>
                    Pengajuan akan dipindahkan ke menu <strong>Arsip Pengajuan</strong> agar tidak bercampur dengan pengajuan yang masih dalam proses verifikasi.
                  </>
                )}
              </p>

              {archiveModal.isPermanentDelete ? (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Perhatian:</strong> Pengajuan yang dihapus secara permanen tidak dapat dikembalikan dan akan terhapus dari riwayat mahasiswa.
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Pengajuan yang diarsipkan tetap tercatat pada riwayat pengajuan mahasiswa.
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 p-4 bg-slate-50 border-t border-slate-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() =>
                  setArchiveModal({ open: false, item: null, isBatchAll: false, isRestore: false, isPermanentDelete: false, submitting: false })
                }
                disabled={archiveModal.submitting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-200 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleArchiveSubmit}
                disabled={archiveModal.submitting}
                className={`px-4 py-2 rounded-xl text-white shadow-xs flex items-center gap-1.5 transition ${
                  archiveModal.isPermanentDelete
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : archiveModal.isRestore
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {archiveModal.submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {archiveModal.isPermanentDelete
                    ? 'Ya, Hapus Permanen'
                    : archiveModal.isRestore
                    ? 'Ya, Pulihkan ke Aktif'
                    : archiveModal.isBatchAll
                    ? 'Ya, Pindahkan Semua'
                    : 'Ya, Pindahkan ke Arsip'}
                </span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 7: Konfirmasi Keputusan Massal Prodi / Akademik (createPortal document.body) */}
      {mounted && bulkActionModal.open && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!bulkActionModal.submitting) {
              setBulkActionModal({ open: false, type: 'PRODI', decision: 'SETUJU', ids: [], notes: '', submitting: false })
            }
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 my-auto animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl ${
                    bulkActionModal.decision === 'SETUJU' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {bulkActionModal.decision === 'SETUJU' ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    {bulkActionModal.type === 'PRODI'
                      ? bulkActionModal.decision === 'SETUJU'
                        ? 'Setujui Verifikasi Prodi (Massal)'
                        : 'Tolak Pengajuan Prodi (Massal)'
                      : bulkActionModal.decision === 'SETUJU'
                      ? 'Setujui Akhir Akademik (Massal)'
                      : 'Tolak Pengajuan Akademik (Massal)'}
                  </h3>
                  <p className="text-[11px] text-slate-500">{bulkActionModal.ids.length} pengajuan terpilih</p>
                </div>
              </div>
              <button
                onClick={() =>
                  setBulkActionModal({ open: false, type: 'PRODI', decision: 'SETUJU', ids: [], notes: '', submitting: false })
                }
                disabled={bulkActionModal.submitting}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div
                className={`p-3.5 rounded-xl border ${
                  bulkActionModal.decision === 'SETUJU'
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50/70 border-rose-200 text-rose-900'
                }`}
              >
                Anda akan memproses <strong>{bulkActionModal.ids.length} pengajuan</strong> sekaligus sebagai{' '}
                <strong>{bulkActionModal.decision === 'SETUJU' ? 'DISETUJUI' : 'DITOLAK'}</strong>.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan / Alasan {bulkActionModal.decision === 'TOLAK' ? '(Wajib diisi, minimal 5 karakter) *' : '(Opsional)'}
                </label>
                <textarea
                  rows={3}
                  value={bulkActionModal.notes}
                  onChange={(e) => setBulkActionModal((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder={
                    bulkActionModal.decision === 'TOLAK'
                      ? 'Tuliskan alasan penolakan yang berlaku untuk pengajuan terpilih...'
                      : 'Tambahkan catatan persetujuan jika diperlukan...'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-ut-navy/20"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 p-4 bg-slate-50 border-t border-slate-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() =>
                  setBulkActionModal({ open: false, type: 'PRODI', decision: 'SETUJU', ids: [], notes: '', submitting: false })
                }
                disabled={bulkActionModal.submitting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-200 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleBulkActionSubmit}
                disabled={bulkActionModal.submitting}
                className={`px-4 py-2 rounded-xl text-white shadow-xs flex items-center gap-1.5 transition ${
                  bulkActionModal.decision === 'SETUJU' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {bulkActionModal.submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {bulkActionModal.decision === 'SETUJU'
                    ? `Setujui ${bulkActionModal.ids.length} Pengajuan`
                    : `Tolak ${bulkActionModal.ids.length} Pengajuan`}
                </span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 8: Konfirmasi Hapus Periode (createPortal document.body) */}
      {mounted && deletePeriodeModal.open && deletePeriodeModal.period && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!deletePeriodeModal.submitting) {
              setDeletePeriodeModal({ open: false, period: null, submitting: false })
            }
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 my-auto animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-700">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Hapus Periode Pengguguran</h3>
                  <p className="text-[11px] text-slate-500">Konfirmasi penghapusan jadwal periode</p>
                </div>
              </div>
              <button
                onClick={() => setDeletePeriodeModal({ open: false, period: null, submitting: false })}
                disabled={deletePeriodeModal.submitting}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-600">
              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 text-rose-900 space-y-1">
                <div className="font-bold text-sm">{deletePeriodeModal.period.nama}</div>
                <div className="text-[11px] text-rose-700">
                  Tahun Akademik {deletePeriodeModal.period.tahunAkademik} &bull; Semester {deletePeriodeModal.period.semester}
                </div>
              </div>
              <p className="leading-relaxed">
                Apakah Anda yakin ingin menghapus periode ini? Periode yang dihapus tidak dapat dipulihkan kembali.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 p-4 bg-slate-50 border-t border-slate-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setDeletePeriodeModal({ open: false, period: null, submitting: false })}
                disabled={deletePeriodeModal.submitting}
                className="h-9 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-200 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletePeriodeModal.submitting}
                onClick={async () => {
                  if (!deletePeriodeModal.period) return
                  try {
                    setDeletePeriodeModal((prev) => ({ ...prev, submitting: true }))
                    const res = await fetch(`/api/akademik/pengguguran/periode/${deletePeriodeModal.period.id}`, {
                      method: 'DELETE',
                    })
                    const json = await res.json()
                    if (!res.ok) {
                      showToast(json.error || 'Gagal menghapus periode.', 'error')
                      setDeletePeriodeModal((prev) => ({ ...prev, submitting: false }))
                      return
                    }
                    showToast(json.message || 'Periode berhasil dihapus.', 'success')
                    setDeletePeriodeModal({ open: false, period: null, submitting: false })
                    fetchPeriodes()
                    pengguguranTabCache.clear()
                    fetchData(true)
                  } catch {
                    showToast('Gagal menghubungi server.', 'error')
                    setDeletePeriodeModal((prev) => ({ ...prev, submitting: false }))
                  }
                }}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white shadow-xs flex items-center gap-1.5 transition"
              >
                {deletePeriodeModal.submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Hapus Periode</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Template Surat Permohonan untuk Admin / Akademik / Prodi */}
      {selectedItem && (
        <SuratTemplateModal
          open={showSuratModal}
          onClose={() => setShowSuratModal(false)}
          nomorPengajuan={selectedItem.nomorPengajuan}
          studentName={selectedItem.namaMahasiswa}
          nim={selectedItem.nim}
          prodiName={selectedItem.prodiName}
          utDaerah={selectedItem.utDaerahSurat || undefined}
          masaRegistrasi={selectedItem.masaRegistrasiSurat || selectedItem.periode?.semester}
          kota={selectedItem.kotaSurat || undefined}
          courses={
            Array.isArray(selectedItem.items) && selectedItem.items.length > 0
              ? selectedItem.items
                  .filter((it: any) => it.status !== 'DITOLAK_PRODI' && it.status !== 'DITOLAK_AKADEMIK')
                  .map((it: any) => ({ kodeMatkul: it.kodeMatkul, namaMatkul: it.namaMatkul, sks: it.sks, grade: it.grade }))
              : [{ kodeMatkul: selectedItem.kodeMatkul, namaMatkul: selectedItem.namaMatkul, sks: selectedItem.sks }]
          }
          signatureData={selectedItem.signatureData}
          readOnly={true}
          viewerRole="staff"
        />
      )}

      {/* MODAL: Konfirmasi Ubah Kategori / Kebijakan Mata Kuliah */}
      {mounted && mkConfirmModal.open && mkConfirmModal.course && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm z-[999999] p-4 overflow-y-auto flex items-center justify-center animate-in fade-in duration-150"
          onClick={() => !mkConfirmModal.submitting && setMkConfirmModal({ open: false, course: null, action: 'kategori', submitting: false })}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
                  <AlertCircle className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 text-sm">
                  {mkConfirmModal.action === 'kategori'
                    ? 'Konfirmasi Perubahan Kategori Mata Kuliah'
                    : 'Konfirmasi Kebijakan Pengguguran'}
                </h3>
              </div>
              <button
                type="button"
                disabled={mkConfirmModal.submitting}
                onClick={() => setMkConfirmModal({ open: false, course: null, action: 'kategori', submitting: false })}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-3 text-xs text-slate-600">
              {mkConfirmModal.action === 'kategori' ? (
                <>
                  <p className="leading-relaxed">
                    Apakah Anda yakin ingin mengubah kategori mata kuliah{' '}
                    <strong className="text-slate-900">
                      {mkConfirmModal.course.kodeMatkul} &ndash; {mkConfirmModal.course.namaMatkul}
                    </strong>{' '}
                    menjadi{' '}
                    <strong className="text-slate-900">
                      {mkConfirmModal.course.kategori === 'INTI' ? 'Non-Inti' : 'Inti'}
                    </strong>
                    ?
                  </p>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                    {mkConfirmModal.course.kategori === 'INTI'
                      ? 'Setelah diubah ke Non-Inti, mata kuliah ini dapat diajukan untuk pengguguran oleh mahasiswa (selama tidak dikecualikan).'
                      : 'Setelah diubah ke Inti, mata kuliah ini terkunci dan tidak dapat diajukan untuk pengguguran oleh mahasiswa.'}
                  </div>
                </>
              ) : (
                <>
                  <p className="leading-relaxed">
                    Apakah Anda yakin ingin{' '}
                    <strong className="text-slate-900">
                      {mkConfirmModal.course.canDrop === false ? 'mengizinkan' : 'mengecualikan'}
                    </strong>{' '}
                    pengguguran untuk mata kuliah{' '}
                    <strong className="text-slate-900">
                      {mkConfirmModal.course.kodeMatkul} &ndash; {mkConfirmModal.course.namaMatkul}
                    </strong>
                    ?
                  </p>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                    {mkConfirmModal.course.canDrop === false
                      ? 'Mata kuliah ini akan kembali dapat dipilih mahasiswa pada pengajuan pengguguran.'
                      : 'Mata kuliah ini akan ditandai Dikecualikan dan tidak dapat diajukan untuk pengguguran.'}
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={mkConfirmModal.submitting}
                onClick={() => setMkConfirmModal({ open: false, course: null, action: 'kategori', submitting: false })}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={mkConfirmModal.submitting}
                onClick={async () => {
                  const targetCourse = mkConfirmModal.course
                  if (!targetCourse) return
                  setMkConfirmModal((prev) => ({ ...prev, submitting: true }))
                  if (mkConfirmModal.action === 'kategori') {
                    await handleToggleKategori(targetCourse)
                  } else {
                    await handleToggleCanDrop(targetCourse)
                  }
                  setMkConfirmModal({ open: false, course: null, action: 'kategori', submitting: false })
                }}
                className="px-5 py-2 rounded-xl bg-ut-navy hover:bg-ut-navy/90 text-white text-xs font-semibold shadow-xs transition disabled:opacity-60"
              >
                {mkConfirmModal.submitting ? 'Menyimpan...' : 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Floating Toast Notification Container (createPortal document.body) */}
      {mounted && toast && createPortal(
        <div className="fixed top-5 right-5 z-[9999999] animate-in fade-in slide-in-from-top-4 duration-200">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md text-xs font-semibold flex items-center gap-3 ${
              toast.type === 'success'
                ? 'bg-slate-900/95 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-900/95 text-rose-400 border-rose-500/30'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="text-white font-medium">{toast.message}</span>
            <button
              onClick={() => setToast(null)}
              className="ml-2 text-slate-400 hover:text-white p-0.5 rounded transition"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

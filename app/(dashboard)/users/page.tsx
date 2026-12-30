'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus,
  UserCog,
  Trash2,
  Pencil,
  Search,
  X,
  CheckCircle,
  XCircle,
  Eye,
  EyeOff,
  Lock,
  GraduationCap,
  ShieldCheck,
  KeyRound,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { Pagination } from '@/components/ui/pagination'
import { PageBanner } from '@/components/ui/page-banner'
import { PRODI_OPTIONS } from '@/lib/pengguguran-utils'

type RoleOption = {
  id: string
  name: string
  slug: string
  isSystem?: boolean
}

type User = {
  id: string
  name: string
  email: string
  status: 'ACTIVE' | 'INACTIVE'
  roleId: string
  role: RoleOption
  createdAt: string
}

type StudentAccount = {
  nim: string
  name: string
  prodi: string
  prodiCode: string | null
  semester: number
  status: string
  email: string | null
  hasPassword: boolean
  isVerified: boolean
  emailVerifiedAt: string | null
  lastLoginAt: string | null
  pengajuanCount: number
}

const USERS_CACHE_TTL_MS = 5 * 60 * 1000
const staffUsersCache = new Map<string, { items: User[]; total: number; ts: number }>()
let rolesDropdownCache: { roles: RoleOption[]; ts: number } | null = null
const studentAccountsCache = new Map<
  string,
  {
    data: StudentAccount[]
    total: number
    summary: { totalRegistered: number; totalVerified: number; totalUnverified: number }
    ts: number
  }
>()

const userSchema = z.object({
  name: z.string().min(2, 'Nama minimal 2 karakter'),
  email: z.string().email('Email tidak valid'),
  password: z.string().optional(),
  roleId: z.string().min(1, 'Pilih role untuk user'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
})
type UserForm = z.infer<typeof userSchema>

import { useDebounce } from '@/hooks/useDebounce'

export default function UsersPage() {
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState<'staff' | 'mahasiswa'>('staff')
  const [users, setUsers] = useState<User[]>([])
  const [staffTotal, setStaffTotal] = useState(0)
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Portal Mahasiswa Accounts State
  const [studentAccounts, setStudentAccounts] = useState<StudentAccount[]>([])
  const [studentLoading, setStudentLoading] = useState(false)
  const [studentSearch, setStudentSearch] = useState('')
  const debouncedStudentSearch = useDebounce(studentSearch, 300)
  const [studentScope, setStudentScope] = useState<'registered' | 'all'>('registered')
  const [studentVerifiedFilter, setStudentVerifiedFilter] = useState<'ALL' | 'VERIFIED' | 'UNVERIFIED'>('ALL')
  const [studentPage, setStudentPage] = useState(1)
  const [studentPageSize, setStudentPageSize] = useState(10)
  const [studentTotal, setStudentTotal] = useState(0)
  const [studentSummary, setStudentSummary] = useState({ totalRegistered: 0, totalVerified: 0, totalUnverified: 0 })

  const [studentModalOpen, setStudentModalOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<StudentAccount | null>(null)
  const [studentForm, setStudentForm] = useState({
    nim: '',
    name: '',
    email: '',
    password: '',
    prodiCode: 'FSIH',
    isVerified: true,
  })
  const [showStudentPassword, setShowStudentPassword] = useState(false)
  const [studentSubmitting, setStudentSubmitting] = useState(false)
  const [studentFormError, setStudentFormError] = useState<string | null>(null)
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<StudentAccount | null>(null)
  const [studentDeleteLoading, setStudentDeleteLoading] = useState(false)
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type })
    setTimeout(() => setToastMsg(null), 3500)
  }

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UserForm>({ resolver: zodResolver(userSchema) })

  const loadData = async (force = false, silent = false) => {
    const queryKey = `${currentPage}|${pageSize}|${debouncedSearch}`
    const cachedStaff = staffUsersCache.get(queryKey)
    const cachedRoles = rolesDropdownCache

    if (
      !force &&
      cachedStaff &&
      cachedRoles &&
      Date.now() - cachedStaff.ts < USERS_CACHE_TTL_MS &&
      Date.now() - cachedRoles.ts < USERS_CACHE_TTL_MS
    ) {
      setUsers(cachedStaff.items)
      setStaffTotal(cachedStaff.total)
      setRoles(cachedRoles.roles)
      setLoading(false)
      return
    }

    if (!silent) setLoading(true)
    const params = new URLSearchParams({
      page: String(currentPage),
      limit: String(pageSize),
      search: debouncedSearch,
    })
    const [resUsers, resRoles] = await Promise.all([
      fetch(`/api/users?${params.toString()}`, { cache: 'no-store' }),
      cachedRoles && Date.now() - cachedRoles.ts < USERS_CACHE_TTL_MS && !force
        ? Promise.resolve(null)
        : fetch('/api/roles', { cache: 'no-store' }),
    ])

    if (resUsers.ok) {
      const json = await resUsers.json()
      const nextItems = Array.isArray(json) ? json : json.items || []
      const nextTotal = Array.isArray(json) ? json.length : json.total ?? 0
      setUsers(nextItems)
      setStaffTotal(nextTotal)
      staffUsersCache.set(queryKey, { items: nextItems, total: nextTotal, ts: Date.now() })
    }
    if (resRoles && resRoles.ok) {
      const nextRoles = await resRoles.json()
      setRoles(nextRoles)
      rolesDropdownCache = { roles: nextRoles, ts: Date.now() }
    } else if (cachedRoles) {
      setRoles(cachedRoles.roles)
    }
    setLoading(false)
  }

  const loadStudentAccounts = async (force = false, silent = false) => {
    const queryKey = `${studentPage}|${studentPageSize}|${debouncedStudentSearch}|${studentScope}|${studentVerifiedFilter}`
    const cached = studentAccountsCache.get(queryKey)
    if (!force && cached && Date.now() - cached.ts < USERS_CACHE_TTL_MS) {
      setStudentAccounts(cached.data)
      setStudentTotal(cached.total)
      setStudentSummary(cached.summary)
      setStudentLoading(false)
      return
    }

    try {
      if (!silent) setStudentLoading(true)
      const params = new URLSearchParams({
        page: String(studentPage),
        limit: String(studentPageSize),
        search: debouncedStudentSearch,
        scope: studentScope,
        verified: studentVerifiedFilter,
      })
      const res = await fetch(`/api/users/mahasiswa?${params.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (json.success) {
        setStudentAccounts(json.data)
        setStudentTotal(json.meta.total)
        setStudentSummary(json.summary)
        studentAccountsCache.set(queryKey, {
          data: json.data,
          total: json.meta.total,
          summary: json.summary,
          ts: Date.now(),
        })
      }
    } catch (err) {
      console.error('Error loading student accounts:', err)
    } finally {
      setStudentLoading(false)
    }
  }

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (activeTab === 'staff') {
      loadData()
    }
  }, [activeTab, currentPage, pageSize, debouncedSearch])

  useEffect(() => {
    if (activeTab === 'mahasiswa') {
      loadStudentAccounts()
    }
  }, [activeTab, studentPage, studentPageSize, debouncedStudentSearch, studentScope, studentVerifiedFilter])

  const handleSearchChange = (val: string) => {
    setSearch(val)
    setCurrentPage(1)
  }

  const openCreate = () => {
    setEditingUser(null)
    setShowPassword(false)
    reset({ name: '', email: '', password: '', roleId: roles[0]?.id ?? '', status: 'ACTIVE' })
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (user: User) => {
    setEditingUser(user)
    setShowPassword(false)
    reset({ name: user.name, email: user.email, password: '', roleId: user.roleId, status: user.status })
    setError(null)
    setModalOpen(true)
  }

  const onSubmit = async (data: UserForm) => {
    setError(null)

    if (!editingUser && (!data.password || data.password.length < 6)) {
      setError('Password minimal 6 karakter untuk pengguna baru')
      return
    }

    const url = editingUser ? `/api/users/${editingUser.id}` : '/api/users'
    const method = editingUser ? 'PUT' : 'POST'

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error ?? 'Gagal menyimpan data pengguna')
      return
    }
    if (editingUser) {
      const nextRole = roles.find((r) => r.id === data.roleId) || editingUser.role
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id
            ? { ...u, name: data.name, email: data.email, roleId: data.roleId, status: data.status, role: nextRole }
            : u
        )
      )
    }
    setModalOpen(false)
    staffUsersCache.clear()
    void loadData(true, true)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    const deletedId = deleteTarget.id
    const res = await fetch(`/api/users/${deletedId}`, { method: 'DELETE' })
    const json = await res.json()
    if (!res.ok) {
      showToast(json.error ?? 'Gagal menghapus pengguna', 'error')
      setDeleteTarget(null)
      return
    }
    setUsers((prev) => prev.filter((u) => u.id !== deletedId))
    setStaffTotal((prev) => Math.max(0, prev - 1))
    setDeleteTarget(null)
    staffUsersCache.clear()
    void loadData(true, true)
  }

  const openCreateStudent = () => {
    setEditingStudent(null)
    setShowStudentPassword(false)
    setStudentFormError(null)
    setStudentForm({
      nim: '',
      name: '',
      email: '',
      password: '',
      prodiCode: 'FSIH',
      isVerified: true,
    })
    setStudentModalOpen(true)
  }

  const openEditStudent = (student: StudentAccount) => {
    setEditingStudent(student)
    setShowStudentPassword(false)
    setStudentFormError(null)
    setStudentForm({
      nim: student.nim,
      name: student.name,
      email: student.email || '',
      password: '',
      prodiCode: student.prodiCode || 'FSIH',
      isVerified: student.isVerified,
    })
    setStudentModalOpen(true)
  }

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    setStudentFormError(null)

    if (!editingStudent && (!studentForm.nim.trim() || !studentForm.password.trim())) {
      setStudentFormError('NIM dan Password wajib diisi untuk akun baru.')
      return
    }

    if (studentForm.password.trim() && studentForm.password.trim().length < 6) {
      setStudentFormError('Password minimal 6 karakter.')
      return
    }

    try {
      setStudentSubmitting(true)
      const url = editingStudent
        ? `/api/users/mahasiswa/${encodeURIComponent(editingStudent.nim)}`
        : '/api/users/mahasiswa'
      const method = editingStudent ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(studentForm),
      })
      const json = await res.json()
      if (!res.ok) {
        setStudentFormError(json.error || 'Gagal menyimpan data akun mahasiswa')
        return
      }

      if (editingStudent) {
        setStudentAccounts((prev) =>
          prev.map((s) =>
            s.nim === editingStudent.nim
              ? {
                  ...s,
                  name: studentForm.name.trim() || s.name,
                  email: studentForm.email.trim().toLowerCase() || s.email,
                  isVerified: studentForm.isVerified,
                }
              : s
          )
        )
      }
      setStudentModalOpen(false)
      showToast(json.message || 'Akun mahasiswa berhasil disimpan.', 'success')
      studentAccountsCache.clear()
      void loadStudentAccounts(true, true)
    } catch {
      setStudentFormError('Terjadi kesalahan koneksi ke server.')
    } finally {
      setStudentSubmitting(false)
    }
  }

  const confirmDeleteStudent = async () => {
    if (!deleteStudentTarget) return
    try {
      setStudentDeleteLoading(true)
      const res = await fetch(`/api/users/mahasiswa/${encodeURIComponent(deleteStudentTarget.nim)}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) {
        showToast(json.error || 'Gagal menghapus akun mahasiswa', 'error')
      } else {
        const deletedNim = deleteStudentTarget.nim
        showToast(json.message || 'Akun mahasiswa berhasil dihapus.', 'success')
        setStudentAccounts((prev) => prev.filter((item) => item.nim !== deletedNim))
        setStudentTotal((prev) => Math.max(0, prev - 1))
        studentAccountsCache.clear()
        void loadStudentAccounts(true, true)
      }
    } catch {
      showToast('Gagal menghubungi server.', 'error')
    } finally {
      setStudentDeleteLoading(false)
      setDeleteStudentTarget(null)
    }
  }

  const filteredUsers = users
  const paginatedUsers = users

  return (
    <div className="space-y-6">
      <PageBanner
        title="Manajemen Pengguna"
        description="Kelola akun petugas fakultas, program studi, serta akun mahasiswa pada Portal Mahasiswa."
      />

      {/* Tab Navigation & Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl w-fit">
          <button
            onClick={() => setActiveTab('staff')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-150 ${
              activeTab === 'staff'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <UserCog className="w-4 h-4 text-slate-600" />
            <span>Pengguna Sistem (Staff &amp; Prodi)</span>
          </button>

          <button
            onClick={() => setActiveTab('mahasiswa')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-150 ${
              activeTab === 'mahasiswa'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <GraduationCap className="w-4 h-4 text-blue-600" />
            <span>Akun Portal Mahasiswa</span>
          </button>
        </div>

        {activeTab === 'staff' ? (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold text-xs transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pengguna</span>
          </button>
        ) : (
          <button
            onClick={openCreateStudent}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold text-xs transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Akun Mahasiswa</span>
          </button>
        )}
      </div>

      {activeTab === 'staff' && (
        <>
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Cari nama, email, atau role..."
                className="input pl-10"
              />
            </div>
          </div>

          <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-5 py-3 font-medium">Pengguna</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Tanggal Dibuat</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    Memuat data user...
                  </td>
                </tr>
              )}
              {!loading && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    Tidak ada data user ditemukan.
                  </td>
                </tr>
              )}
              {paginatedUsers.map((user) => (
                <tr key={user.id} className="border-t border-slate-100">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                        <UserCog className="w-4 h-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-slate-800">{user.name}</p>
                        <p className="text-xs text-slate-400">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                      {user.role.name}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    {user.status === 'ACTIVE' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                        <CheckCircle className="w-3 h-3" /> Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                        <XCircle className="w-3 h-3" /> Nonaktif
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-500 text-xs">
                    {new Date(user.createdAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => openEdit(user)}
                        className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-primary"
                        title="Edit User"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {user.role?.isSystem || user.role?.slug === 'superadmin' || user.email === 'admin@kampus.ac.id' ? (
                        <span
                          className="p-2 text-slate-300 cursor-not-allowed inline-flex items-center"
                          title="Akun Super Admin Terproteksi (Tidak dapat dihapus)"
                        >
                          <Lock className="w-4 h-4" />
                        </span>
                      ) : (
                        <button
                          onClick={() => setDeleteTarget(user)}
                          className="p-2 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500"
                          title="Hapus User"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && (
          <Pagination
            currentPage={currentPage}
            totalItems={staffTotal}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
          />
        )}
      </div>
        </>
      )}

      {activeTab === 'mahasiswa' && (
        <div className="space-y-4">
          {/* Summary Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="card p-4 border-t-2 border-t-blue-600 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Akun Portal Aktif</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{studentSummary.totalRegistered}</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
            </div>
            <div className="card p-4 border-t-2 border-t-emerald-600 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Email Terverifikasi</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{studentSummary.totalVerified}</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle className="w-5 h-5" />
              </div>
            </div>
            <div className="card p-4 border-t-2 border-t-amber-500 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Belum Verifikasi</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{studentSummary.totalUnverified}</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <XCircle className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => {
                    setStudentSearch(e.target.value)
                    setStudentPage(1)
                  }}
                  placeholder="Cari NIM, nama, email, atau program studi..."
                  className="input pl-10"
                />
              </div>

              <select
                value={studentScope}
                onChange={(e) => {
                  setStudentScope(e.target.value as 'registered' | 'all')
                  setStudentPage(1)
                }}
                className="input bg-white w-auto text-xs font-medium"
              >
                <option value="registered">Akun Terdaftar</option>
                <option value="all">Semua Data Mahasiswa</option>
              </select>

              <select
                value={studentVerifiedFilter}
                onChange={(e) => {
                  setStudentVerifiedFilter(e.target.value as 'ALL' | 'VERIFIED' | 'UNVERIFIED')
                  setStudentPage(1)
                }}
                className="input bg-white w-auto text-xs font-medium"
              >
                <option value="ALL">Semua Status Verifikasi</option>
                <option value="VERIFIED">Sudah Terverifikasi</option>
                <option value="UNVERIFIED">Belum Verifikasi</option>
              </select>
            </div>

            <button
              onClick={() => loadStudentAccounts(true)}
              className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition self-end sm:self-auto"
              title="Muat ulang data akun mahasiswa"
            >
              <RefreshCw className={`w-4 h-4 ${studentLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Table */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="px-5 py-3 font-medium">Mahasiswa</th>
                    <th className="px-5 py-3 font-medium">Program Studi</th>
                    <th className="px-5 py-3 font-medium">Email &amp; Verifikasi</th>
                    <th className="px-5 py-3 font-medium">Keamanan Akun</th>
                    <th className="px-5 py-3 font-medium">Masuk Terakhir</th>
                    <th className="px-5 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {studentLoading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                        Memuat data akun mahasiswa...
                      </td>
                    </tr>
                  ) : studentAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                        Tidak ada akun mahasiswa yang ditemukan.
                      </td>
                    </tr>
                  ) : (
                    studentAccounts.map((st) => (
                      <tr key={st.nim} className="border-t border-slate-100 hover:bg-slate-50/70 transition">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                              <GraduationCap className="w-4 h-4 text-blue-600" />
                            </div>
                            <div>
                              <p className="font-medium text-slate-800">{st.name}</p>
                              <p className="text-xs font-mono text-slate-500">NIM: {st.nim}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <span className="text-xs font-semibold text-slate-800 block">{st.prodi || '-'}</span>
                        </td>
                        <td className="px-5 py-3">
                          <div className="text-xs text-slate-700 mb-0.5">{st.email || <span className="text-slate-400 italic">Belum ada email</span>}</div>
                          {st.isVerified ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle className="w-3.5 h-3.5" /> Terverifikasi
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <XCircle className="w-3.5 h-3.5" /> Belum Verifikasi
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          {st.hasPassword ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <KeyRound className="w-3.5 h-3.5 text-blue-600" /> Kata Sandi Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                              Belum Diatur
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-slate-500 text-xs">
                          {st.lastLoginAt
                            ? new Date(st.lastLoginAt).toLocaleString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '-'}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => openEditStudent(st)}
                              className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-primary"
                              title="Ubah Data & Kata Sandi"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeleteStudentTarget(st)}
                              className="p-2 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500"
                              title="Hapus Akun"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!studentLoading && (
              <Pagination
                currentPage={studentPage}
                totalItems={studentTotal}
                pageSize={studentPageSize}
                onPageChange={setStudentPage}
                onPageSizeChange={setStudentPageSize}
              />
            )}
          </div>
        </div>
      )}

      {/* Modal Form */}
      {mounted && modalOpen && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="card w-full max-w-md p-6 relative">
            <button onClick={() => setModalOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-semibold text-slate-800 mb-4">
              {editingUser ? 'Edit User' : 'Tambah User Baru'}
            </h2>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Nama Lengkap</label>
                <input {...register('name')} className="input" placeholder="cth. Dr. Budi Santoso" />
                {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Email</label>
                <input {...register('email')} type="email" className="input" placeholder="budi@kampus.ac.id" />
                {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">
                  Password {editingUser && <span className="text-xs text-slate-400">(Kosongkan jika tidak diubah)</span>}
                </label>
                <div className="relative">
                  <input
                    {...register('password')}
                    type={showPassword ? 'text' : 'password'}
                    className="input pr-10"
                    placeholder={editingUser ? '••••••••' : 'Password baru'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition p-1 rounded-lg"
                    title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Role</label>
                <select {...register('roleId')} className="input bg-white">
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.slug})
                    </option>
                  ))}
                </select>
                {errors.roleId && <p className="text-xs text-red-500 mt-1">{errors.roleId.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Status Akun</label>
                <select {...register('status')} className="input bg-white">
                  <option value="ACTIVE">Aktif</option>
                  <option value="INACTIVE">Nonaktif</option>
                </select>
              </div>

              {error && <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</div>}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Batal
                </button>
                <button type="submit" disabled={isSubmitting} className="btn-primary">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Confirm */}
      {mounted && deleteTarget && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="card w-full max-w-sm p-6">
            <h2 className="text-lg font-semibold text-slate-800 mb-2">Hapus User?</h2>
            <p className="text-sm text-slate-500 mb-5">
              User <span className="font-medium">{deleteTarget.name}</span> ({deleteTarget.email}) akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="btn-secondary">
                Batal
              </button>
              <button onClick={confirmDelete} className="bg-red-500 text-white rounded-xl px-4 py-2 font-medium hover:bg-red-600">
                Hapus
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* Modal Form Mahasiswa */}
      {mounted && studentModalOpen && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="card w-full max-w-md p-6 relative">
            <button
              onClick={() => !studentSubmitting && setStudentModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-semibold text-slate-800 mb-1">
              {editingStudent ? 'Edit Akun Portal Mahasiswa' : 'Tambah Akun Portal Mahasiswa'}
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              {editingStudent
                ? `Perbarui informasi akun atau atur ulang password untuk NIM ${editingStudent.nim}`
                : 'Buat atau aktifkan akun akses mahasiswa untuk masuk ke Portal Mahasiswa'}
            </p>

            <form onSubmit={handleSaveStudent} className="space-y-3.5">
              {!editingStudent && (
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">NIM *</label>
                  <input
                    type="text"
                    required
                    value={studentForm.nim}
                    onChange={(e) => setStudentForm({ ...studentForm, nim: e.target.value })}
                    className="input font-mono"
                    placeholder="cth. 048143543"
                  />
                </div>
              )}

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Nama Mahasiswa</label>
                <input
                  type="text"
                  required
                  value={studentForm.name}
                  onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                  className="input"
                  placeholder="Nama lengkap mahasiswa"
                />
              </div>

              {!editingStudent && (
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Program Studi</label>
                  <select
                    value={studentForm.prodiCode}
                    onChange={(e) => setStudentForm({ ...studentForm, prodiCode: e.target.value })}
                    className="input bg-white"
                  >
                    {PRODI_OPTIONS.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Alamat Email</label>
                <input
                  type="email"
                  value={studentForm.email}
                  onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                  className="input"
                  placeholder="email@mahasiswa.ut.ac.id"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">
                  Password Baru{' '}
                  {editingStudent && (
                    <span className="text-xs text-slate-400 font-normal">(Kosongkan jika tidak ingin mengubah)</span>
                  )}
                </label>
                <div className="relative">
                  <input
                    type={showStudentPassword ? 'text' : 'password'}
                    required={!editingStudent}
                    value={studentForm.password}
                    onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })}
                    className="input pr-10"
                    placeholder={editingStudent ? 'Minimal 6 karakter jika diisi' : 'Minimal 6 karakter'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowStudentPassword(!showStudentPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition p-1 rounded-lg"
                    title={showStudentPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showStudentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-sm font-medium text-slate-800">Status Verifikasi Email</p>
                  <p className="text-xs text-slate-500">Aktifkan agar mahasiswa dapat langsung masuk</p>
                </div>
                <input
                  type="checkbox"
                  checked={studentForm.isVerified}
                  onChange={(e) => setStudentForm({ ...studentForm, isVerified: e.target.checked })}
                  className="w-4 h-4 rounded text-primary focus:ring-primary/20 cursor-pointer"
                />
              </div>

              {studentFormError && (
                <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                  {studentFormError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  disabled={studentSubmitting}
                  className="btn-secondary"
                >
                  Batal
                </button>
                <button type="submit" disabled={studentSubmitting} className="btn-primary flex items-center gap-1.5">
                  {studentSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Confirm Student */}
      {mounted && deleteStudentTarget && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="card w-full max-w-sm p-6">
            <h2 className="text-lg font-semibold text-slate-800 mb-2">Hapus Akun Mahasiswa?</h2>
            <p className="text-sm text-slate-500 mb-3">
              Akun portal milik <span className="font-semibold text-slate-800">{deleteStudentTarget.name}</span> (NIM:{' '}
              <span className="font-mono">{deleteStudentTarget.nim}</span>) akan dihapus.
            </p>
            {deleteStudentTarget.pengajuanCount > 0 && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 mb-4">
                Mahasiswa ini memiliki {deleteStudentTarget.pengajuanCount} riwayat pengajuan akademik. Akses masuk dan kredensial portal akan dihapus, sedangkan data pengajuan akademik tetap terjaga.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteStudentTarget(null)}
                disabled={studentDeleteLoading}
                className="btn-secondary"
              >
                Batal
              </button>
              <button
                onClick={confirmDeleteStudent}
                disabled={studentDeleteLoading}
                className="bg-red-500 text-white rounded-xl px-4 py-2 font-medium hover:bg-red-600 flex items-center gap-1.5"
              >
                {studentDeleteLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Hapus Akun</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Toast Notification */}
      {mounted && toastMsg && createPortal(
        <div className="fixed top-5 right-5 z-[9999999] animate-in fade-in slide-in-from-top-4 duration-200">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 ${
              toastMsg.type === 'success'
                ? 'bg-slate-900 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-900 text-rose-400 border-rose-500/30'
            }`}
          >
            <span className="text-white">{toastMsg.text}</span>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

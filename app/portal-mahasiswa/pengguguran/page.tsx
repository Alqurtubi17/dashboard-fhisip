'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  getPortalCache,
  fetchPortalCourses,
  fetchPortalMe,
  invalidatePortalPengguguranCache,
  PORTAL_CACHE_TTL,
} from '@/lib/portal-cache'
import {
  BookX,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  ArrowRight,
  Loader2,
  Info,
  Check,
  X,
  Building2,
  FileCheck2,
  Paperclip,
  FileText,
  Upload,
  Award,
  BookOpen,
  GraduationCap,
  ShieldCheck,
  Lock,
  PlusCircle,
} from 'lucide-react'
import { AcademicCourse } from '@/lib/academic-api'
import { formatWIBDateShort, cleanStudentName } from '@/lib/pengguguran-utils'
import { getSafeErrorMessage } from '@/lib/error-utils'
import { Pagination } from '@/components/ui/pagination'
import { SignaturePad } from '@/components/pengguguran/signature-pad'
import { SuratTemplateModal } from '@/components/pengguguran/surat-template-modal'

export default function StudentPengguguranPage() {
  const router = useRouter()
  const [courses, setCourses] = useState<(AcademicCourse & { alreadyApplied?: boolean; policyBlocked?: boolean; existingSubmissionNumber?: string; existingSubmissionStatus?: string })[]>([])
  const [apiMeta, setApiMeta] = useState<{ source?: string; apiConfigured?: boolean; message?: string }>({})
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'INTI' | 'NON_INTI'>('ALL')
  const [gradeFilter, setGradeFilter] = useState<string>('ALL')
  const [sortBy, setSortBy] = useState<'CODE' | 'GRADE_ASC' | 'GRADE_DESC'>('CODE')
  const [activePeriode, setActivePeriode] = useState<any>(null)
  const [student, setStudent] = useState<any>(null)
  const [prodiPolicy, setProdiPolicy] = useState<{ prodiCode: string; prodiName: string; minSks: number; minIpk: number; maxSemIpk: number } | null>(null)
  const [totalSksDitempuh, setTotalSksDitempuh] = useState<number>(0)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Modal pengajuan & TTD & Surat
  const [selectedCourses, setSelectedCourses] = useState<AcademicCourse[]>([])
  const [showApplyModal, setShowApplyModal] = useState(false)
  const [alasan, setAlasan] = useState('')
  const [lampiranNama, setLampiranNama] = useState('')
  const [lampiranUrl, setLampiranUrl] = useState('')
  const [signatureData, setSignatureData] = useState<string | null>(null)
  const [suratUtDaerah, setSuratUtDaerah] = useState('')
  const [suratMasaRegistrasi, setSuratMasaRegistrasi] = useState('')
  const [suratKota, setSuratKota] = useState('')
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  const [showLessSksConfirm, setShowLessSksConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [pageNotice, setPageNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const [mounted, setMounted] = useState(false)

  const showNotice = (text: string, type: 'success' | 'error' = 'error') => {
    setPageNotice({ text, type })
    setTimeout(() => setPageNotice(null), 4000)
  }

  useEffect(() => {
    setMounted(true)
  }, [])

  // Lock body scroll when modal is open
  useEffect(() => {
    if (showApplyModal) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [showApplyModal])

  // ESC key closes modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showApplyModal && !submitting) {
        setShowApplyModal(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showApplyModal, submitting])

  const applyCoursesAndMe = (courseRes: any, meRes: any) => {
    if (courseRes?.success && Array.isArray(courseRes.data)) {
      setCourses(courseRes.data)
      if (typeof courseRes.totalSksDitempuh === 'number') {
        setTotalSksDitempuh(courseRes.totalSksDitempuh)
      }
      setApiMeta({
        source: courseRes.source,
        apiConfigured: courseRes.apiConfigured,
        message: courseRes.message,
      })
    }

    if (meRes?.success) {
      setStudent(meRes.student)
      setActivePeriode(meRes.activePeriode)
      if (meRes.student?.utDaerah) {
        setSuratUtDaerah((prev) => prev || meRes.student.utDaerah)
      }
      if (meRes.student?.kota) {
        setSuratKota((prev) => prev || meRes.student.kota)
      }
      if (meRes.activePeriode?.semester) {
        setSuratMasaRegistrasi((prev) => prev || meRes.activePeriode.semester)
      }
      if (meRes.prodiPolicy) {
        setProdiPolicy(meRes.prodiPolicy)
      }
    }
  }

  const loadCourses = async (force = false) => {
    const cachedCourses = !force ? getPortalCache('mataKuliah', PORTAL_CACHE_TTL.mataKuliah) : null
    const cachedMe = !force ? getPortalCache('me', PORTAL_CACHE_TTL.me) : null

    if (cachedCourses && cachedMe) {
      applyCoursesAndMe(cachedCourses, cachedMe)
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      const [courseRes, meRes] = await Promise.all([
        fetchPortalCourses(force),
        fetchPortalMe(force),
      ])
      applyCoursesAndMe(courseRes, meRes)
    } catch (err: any) {
      console.error('Failed to load courses:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCourses()
  }, [])

  const GRADE_WEIGHT: Record<string, number> = {
    A: 4.0,
    'A-': 3.7,
    'B+': 3.3,
    B: 3.0,
    'B-': 2.7,
    'C+': 2.3,
    C: 2.0,
    'C-': 1.7,
    D: 1.0,
    E: 0.0,
  }

  const normalizeGrade = (g?: string | null) => {
    const val = String(g || '').trim().toUpperCase()
    if (!val || val === '-' || val === '**' || val === 'BL') return ''
    return val
  }

  const gradeStats = useMemo(() => {
    const counts = new Map<string, number>()
    let lowCount = 0 // <= C (C, C-, D, E)
    let bMinusBelowCount = 0 // <= B- (B-, C+, C, C-, D, E)

    for (const c of courses) {
      const g = normalizeGrade(c.grade)
      if (!g) continue
      counts.set(g, (counts.get(g) || 0) + 1)
      const w = GRADE_WEIGHT[g]
      if (typeof w === 'number') {
        if (w <= 2.0) lowCount++
        if (w <= 2.7) bMinusBelowCount++
      }
    }

    const orderedGrades = Array.from(counts.entries()).sort((a, b) => {
      const wa = GRADE_WEIGHT[a[0]] ?? -1
      const wb = GRADE_WEIGHT[b[0]] ?? -1
      if (wa !== wb) return wb - wa
      return a[0].localeCompare(b[0])
    })

    return { orderedGrades, lowCount, bMinusBelowCount }
  }, [courses])

  // Filter & sort courses
  const filteredCourses = useMemo(() => {
    const list = courses.filter((c) => {
      const matchSearch =
        c.kode_mk.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.nama_mk.toLowerCase().includes(searchQuery.toLowerCase())

      const matchCategory =
        categoryFilter === 'ALL' || c.kategori_mk === categoryFilter

      const g = normalizeGrade(c.grade)
      const w = g ? GRADE_WEIGHT[g] : undefined
      let matchGrade = true
      if (gradeFilter === 'LOW_GRADES') {
        matchGrade = typeof w === 'number' && w <= 2.0
      } else if (gradeFilter === 'B_MINUS_BELOW') {
        matchGrade = typeof w === 'number' && w <= 2.7
      } else if (gradeFilter !== 'ALL') {
        matchGrade = g === gradeFilter
      }

      return matchSearch && matchCategory && matchGrade
    })

    if (sortBy === 'CODE') return list

    return [...list].sort((a, b) => {
      const ga = normalizeGrade(a.grade)
      const gb = normalizeGrade(b.grade)
      const wa = ga && typeof GRADE_WEIGHT[ga] === 'number' ? GRADE_WEIGHT[ga] : -1
      const wb = gb && typeof GRADE_WEIGHT[gb] === 'number' ? GRADE_WEIGHT[gb] : -1

      if (wa === -1 && wb === -1) return a.kode_mk.localeCompare(b.kode_mk)
      if (wa === -1) return 1
      if (wb === -1) return -1
      if (wa !== wb) return sortBy === 'GRADE_ASC' ? wa - wb : wb - wa
      return a.kode_mk.localeCompare(b.kode_mk)
    })
  }, [courses, searchQuery, categoryFilter, gradeFilter, sortBy])

  // Paginated courses for the current view
  const paginatedCourses = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredCourses.slice(start, start + pageSize)
  }, [filteredCourses, currentPage, pageSize])

  const isPengajuanOpen = Boolean(activePeriode?.timeline?.isPengajuanOpen)

  const numericIpk = useMemo(() => {
    return parseFloat(String(student?.ipk || '0').replace(',', '.')) || 0
  }, [student])

  const numericSemester = useMemo(() => {
    return Number(student?.semester) || 1
  }, [student])

  const isBlockedByIpkSemester = useMemo(() => {
    if (!prodiPolicy) return false
    return numericSemester > prodiPolicy.maxSemIpk && numericIpk < prodiPolicy.minIpk
  }, [prodiPolicy, numericSemester, numericIpk])

  const canSubmitNew = isPengajuanOpen && !isBlockedByIpkSemester

  // Eligible courses for application (non-inti, not policy-blocked, and not already applied)
  const eligibleCourses = useMemo(() => {
    return filteredCourses.filter((c) => c.kategori_mk !== 'INTI' && !c.policyBlocked && c.canDrop !== false && !c.alreadyApplied)
  }, [filteredCourses])

  const isAllEligibleSelected = useMemo(() => {
    if (eligibleCourses.length === 0) return false
    return eligibleCourses.every((c) => selectedCourses.some((sc) => sc.kode_mk === c.kode_mk))
  }, [eligibleCourses, selectedCourses])

  const toggleCourseSelection = (course: AcademicCourse) => {
    if (course.kategori_mk === 'INTI' || (course as any).policyBlocked || course.canDrop === false || (course as any).alreadyApplied || !canSubmitNew) return
    setSelectedCourses((prev) => {
      const exists = prev.some((c) => c.kode_mk === course.kode_mk)
      if (exists) {
        return prev.filter((c) => c.kode_mk !== course.kode_mk)
      } else {
        return [...prev, course]
      }
    })
  }

  const handleSelectAll = () => {
    if (isAllEligibleSelected) {
      const eligibleCodes = new Set(eligibleCourses.map((c) => c.kode_mk))
      setSelectedCourses((prev) => prev.filter((c) => !eligibleCodes.has(c.kode_mk)))
    } else {
      setSelectedCourses((prev) => {
        const existingMap = new Map(prev.map((c) => [c.kode_mk, c]))
        for (const ec of eligibleCourses) {
          existingMap.set(ec.kode_mk, ec)
        }
        return Array.from(existingMap.values())
      })
    }
  }

  const totalSelectedSks = useMemo(() => {
    return selectedCourses.reduce((sum, c) => sum + (c.sks || 0), 0)
  }, [selectedCourses])

  const DEFAULT_ALASAN_TEMPLATE = 'Mengajukan pengguguran mata kuliah untuk memperbaiki IPK.'

  // Open apply dialog for single course
  const handleOpenApplySingle = (course: AcademicCourse & { policyBlocked?: boolean }) => {
    if (isBlockedByIpkSemester) {
      showNotice(
        `Pengajuan tidak dapat dilakukan karena IPK Anda (${numericIpk.toFixed(2)}) di bawah batas (${prodiPolicy?.minIpk.toFixed(2)}) pada semester di atas ${prodiPolicy?.maxSemIpk}.`,
        'error'
      )
      return
    }
    if (course.kategori_mk === 'INTI' || course.policyBlocked || course.canDrop === false) {
      showNotice(course.dropIneligibleReason || 'Mata kuliah ini tidak dapat diajukan untuk pengguguran.', 'error')
      return
    }
    setSelectedCourses([course])
    setAlasan(DEFAULT_ALASAN_TEMPLATE)
    setLampiranNama('')
    setLampiranUrl('')
    setSignatureData(null)
    setSubmitError(null)
    setShowApplyModal(true)
  }

  // Open apply dialog for currently selected batch
  const handleOpenApplyBatch = () => {
    if (isBlockedByIpkSemester) {
      showNotice(
        `Pengajuan tidak dapat dilakukan karena IPK Anda (${numericIpk.toFixed(2)}) di bawah batas (${prodiPolicy?.minIpk.toFixed(2)}) pada semester di atas ${prodiPolicy?.maxSemIpk}.`,
        'error'
      )
      return
    }
    if (selectedCourses.length === 0) {
      showNotice('Pilih minimal 1 mata kuliah non-inti untuk diajukan.', 'error')
      return
    }
    setAlasan(DEFAULT_ALASAN_TEMPLATE)
    setLampiranNama('')
    setLampiranUrl('')
    setSignatureData(null)
    setSubmitError(null)
    setShowApplyModal(true)
  }

  const handleFileUploadLampiran = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      setSubmitError('Berkas pendukung harus berformat PDF.')
      e.target.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setSubmitError('Ukuran berkas pendukung maksimal 2 MB.')
      e.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setLampiranUrl(String(reader.result || ''))
      setLampiranNama(file.name)
    }
    reader.readAsDataURL(file)
  }

  const executeSubmitPengajuan = async () => {
    try {
      setSubmitting(true)
      const res = await fetch('/api/mahasiswa/pengguguran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courses: selectedCourses.map((c) => ({
            kode_mk: c.kode_mk,
            nama_mk: c.nama_mk,
            sks: c.sks,
            grade: c.grade,
          })),
          alasan: alasan.trim(),
          lampiranNama: lampiranNama.trim() || undefined,
          lampiranUrl: lampiranUrl.trim() || undefined,
          signatureData,
          utDaerahSurat: suratUtDaerah.trim() || undefined,
          masaRegistrasiSurat: (suratMasaRegistrasi || activePeriode?.semester || '').trim() || undefined,
          kotaSurat: suratKota.trim() || undefined,
          totalSksDitempuh,
          ipkSaatPengajuan: student?.ipk,
        }),
      })

      const json = await res.json()

      if (!res.ok) {
        setSubmitError(json.error || 'Gagal mengirim pengajuan.')
        return
      }

      // Berhasil
      const submittedCount = selectedCourses.length
      invalidatePortalPengguguranCache()
      setShowLessSksConfirm(false)
      setShowApplyModal(false)
      setSelectedCourses([])
      showNotice(
        submittedCount === 1
          ? `Pengajuan pengguguran berhasil dikirim ke Program Studi.`
          : `Pengajuan pengguguran untuk ${submittedCount} mata kuliah berhasil dikirim ke Program Studi.`,
        'success'
      )
      setTimeout(() => {
        router.push('/portal-mahasiswa/riwayat')
      }, 900)
    } catch (err: any) {
      setSubmitError(getSafeErrorMessage(err, 'Terjadi kendala saat mengirim pengajuan. Silakan coba kembali.'))
    } finally {
      setSubmitting(false)
    }
  }

  // Handle submit form
  const handleSubmitPengajuan = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    if (selectedCourses.length === 0) {
      setSubmitError('Pilih minimal satu mata kuliah untuk diajukan.')
      return
    }

    if (!alasan.trim() || alasan.trim().length < 10) {
      setSubmitError('Alasan pengguguran wajib diisi minimal 10 karakter.')
      return
    }

    if (!signatureData) {
      setSubmitError('Silakan bubuhkan tanda tangan digital Anda terlebih dahulu.')
      return
    }

    const effectiveMasa = (suratMasaRegistrasi || activePeriode?.semester || '').trim()
    if (!suratUtDaerah.trim() || !effectiveMasa || !suratKota.trim()) {
      setSubmitError(
        'Harap lengkapi bagian yang masih kosong pada Surat Permohonan (UT Daerah, Masa Registrasi, dan Kota) melalui tombol "Lihat Surat" sebelum mengirim pengajuan.'
      )
      return
    }

    const remainingSks = Math.max(0, totalSksDitempuh - totalSelectedSks)
    const isAboveMaxSem = prodiPolicy ? numericSemester > prodiPolicy.maxSemIpk : numericSemester > 7
    if (isAboveMaxSem && prodiPolicy && (totalSksDitempuh < prodiPolicy.minSks || remainingSks < prodiPolicy.minSks)) {
      setShowLessSksConfirm(true)
      return
    }

    await executeSubmitPengajuan()
  }

  return (
    <div className="space-y-6">
      {pageNotice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in ${
            pageNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {pageNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{pageNotice.text}</span>
          </div>
          <button onClick={() => setPageNotice(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Header Page */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-[#002B49] flex items-center justify-center font-bold shadow-sm">
              <BookX className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                Pengajuan Pengguguran Mata Kuliah
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Program Studi: <strong className="text-slate-800">{student?.prodi}</strong>
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <BookOpen className="w-4 h-4 text-blue-700 shrink-0" />
          <span>{loading ? 'Memuat data...' : `${courses.length} Mata Kuliah Terdaftar`}</span>
        </div>
      </div>

      {/* Ringkasan SKS, IPK, Semester & Ketentuan Program Studi */}
      {!loading && student && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-blue-200 transition-all flex items-start justify-between gap-2 group">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">SKS Ditempuh</div>
              <div className="text-xl font-black text-slate-900 mt-1">{totalSksDitempuh} SKS</div>
              {prodiPolicy && (
                <div className={`text-[11px] mt-0.5 font-medium ${totalSksDitempuh < prodiPolicy.minSks ? 'text-amber-700' : 'text-emerald-700'}`}>
                  Ketentuan Program Studi: min. {prodiPolicy.minSks} SKS
                </div>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-emerald-200 transition-all flex items-start justify-between gap-2 group">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">IPK Terakhir</div>
              <div className="text-xl font-black text-slate-900 mt-1">{numericIpk.toFixed(2)}</div>
              {prodiPolicy && (
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Batas minimal IPK: {prodiPolicy.minIpk.toFixed(2)}
                </div>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Award className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-amber-200 transition-all flex items-start justify-between gap-2 group">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Semester</div>
              <div className="text-xl font-black text-slate-900 mt-1">Semester {numericSemester}</div>
              {prodiPolicy && (
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Batas ketentuan hingga semester {prodiPolicy.maxSemIpk}
                </div>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex items-start justify-between gap-2 group">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Kelayakan</div>
              <div className={`text-sm font-bold mt-1.5 ${isBlockedByIpkSemester ? 'text-rose-700' : 'text-emerald-700'}`}>
                {isBlockedByIpkSemester ? 'Tidak Memenuhi Syarat' : 'Dapat Mengajukan'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {isBlockedByIpkSemester
                  ? `IPK di bawah ${prodiPolicy?.minIpk.toFixed(2)} & di atas semester ${prodiPolicy?.maxSemIpk}`
                  : numericSemester <= (prodiPolicy?.maxSemIpk ?? 7)
                  ? 'Bebas mengajukan mata kuliah Non-Inti'
                  : 'Mengikuti ketentuan Program Studi'}
              </div>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${
                isBlockedByIpkSemester ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isBlockedByIpkSemester ? <XCircle className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
            </div>
          </div>
        </div>
      )}

      {/* Alert Blokir IPK < Batas & Semester > 7 */}
      {!loading && isBlockedByIpkSemester && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-3 shadow-sm">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Pengajuan Pengguguran Tidak Dapat Dilakukan</p>
            <p className="mt-0.5 text-rose-800">
              IPK Anda saat ini (<strong>{numericIpk.toFixed(2)}</strong>) berada di bawah batas kelulusan (
              <strong>{prodiPolicy?.minIpk.toFixed(2)}</strong>) dan Anda berada pada semester di atas{' '}
              <strong>{prodiPolicy?.maxSemIpk}</strong> (Semester {numericSemester}). Sesuai ketentuan Program Studi,
              pengguguran mata kuliah tidak dapat diajukan.
            </p>
          </div>
        </div>
      )}

      {/* Timeline Status Alert */}
      {!loading && !isPengajuanOpen && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3 shadow-sm animate-in fade-in duration-200">
          <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Periode Pengajuan Pengguguran Saat Ini Ditutup</p>
            <p className="mt-0.5 text-slate-600">
              Pengajuan hanya dapat dilakukan saat jadwal periode pengajuan mahasiswa dibuka oleh Administrator
              Fakultas. Anda tetap dapat meninjau daftar mata kuliah dan status kelayakan di bawah ini.
            </p>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari kode atau nama mata kuliah..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={categoryFilter}
              onChange={(e: any) => {
                setCategoryFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="flex-1 sm:flex-initial px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">Semua Kategori ({courses.length})</option>
              <option value="NON_INTI">Hanya Non-Inti (Dapat Diajukan)</option>
              <option value="INTI">Hanya Inti (Tidak Dapat Digugurkan)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e: any) => {
                setSortBy(e.target.value)
                setCurrentPage(1)
              }}
              className="flex-1 sm:flex-initial px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="CODE">Urutkan: Kode MK</option>
              <option value="GRADE_ASC">Nilai Terendah Dulu</option>
              <option value="GRADE_DESC">Nilai Tertinggi Dulu</option>
            </select>

            {(searchQuery || categoryFilter !== 'ALL' || gradeFilter !== 'ALL' || sortBy !== 'CODE') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setCategoryFilter('ALL')
                  setGradeFilter('ALL')
                  setSortBy('CODE')
                  setCurrentPage(1)
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Smart Filter Nilai */}
        {gradeStats.orderedGrades.length > 0 && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1">
              <Filter className="w-3 h-3" />
              Filter Nilai:
            </span>
            <button
              type="button"
              onClick={() => {
                setGradeFilter('ALL')
                setCurrentPage(1)
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                gradeFilter === 'ALL'
                  ? 'bg-[#002B49] text-white border-[#002B49]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Semua Nilai
            </button>

            {gradeStats.lowCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setGradeFilter('LOW_GRADES')
                  setCurrentPage(1)
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  gradeFilter === 'LOW_GRADES'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                Perlu Perbaikan IPK (&le; C) &bull; {gradeStats.lowCount}
              </button>
            )}

            {gradeStats.bMinusBelowCount > gradeStats.lowCount && (
              <button
                type="button"
                onClick={() => {
                  setGradeFilter('B_MINUS_BELOW')
                  setCurrentPage(1)
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  gradeFilter === 'B_MINUS_BELOW'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                }`}
              >
                Nilai &le; B- &bull; {gradeStats.bMinusBelowCount}
              </button>
            )}

            <span className="text-slate-300 mx-0.5 hidden sm:inline">|</span>

            {gradeStats.orderedGrades.map(([grade, count]) => (
              <button
                key={grade}
                type="button"
                onClick={() => {
                  setGradeFilter(gradeFilter === grade ? 'ALL' : grade)
                  setCurrentPage(1)
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  gradeFilter === grade
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {grade} <span className="opacity-70">({count})</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Courses Table */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100 animate-pulse" aria-busy="true" aria-label="Memuat daftar mata kuliah">
            <div className="px-4 py-3.5 bg-slate-50 flex items-center gap-4">
              <div className="w-4 h-4 rounded bg-slate-200" />
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="h-3 w-48 rounded bg-slate-200" />
              <div className="h-3 w-12 rounded bg-slate-200 ml-auto" />
              <div className="h-3 w-16 rounded bg-slate-200" />
            </div>
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="px-4 py-4 flex items-center gap-4">
                <div className="w-4 h-4 rounded bg-slate-200 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-24 rounded bg-slate-200" />
                  <div className="h-3 w-56 max-w-full rounded bg-slate-100" />
                </div>
                <div className="h-4 w-12 rounded bg-slate-100" />
                <div className="h-6 w-14 rounded-lg bg-slate-200" />
                <div className="h-5 w-24 rounded-full bg-slate-100 hidden sm:block" />
              </div>
            ))}
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="py-16 text-center text-slate-400 px-4">
            <BookX className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="font-semibold text-slate-600">
              {courses.length === 0
                ? 'Belum ada mata kuliah yang memiliki nilai pada riwayat akademik Anda.'
                : 'Tidak ada mata kuliah yang cocok dengan pencarian.'}
            </p>
            {courses.length === 0 && (
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Pengguguran mata kuliah hanya dapat diajukan untuk mata kuliah yang telah ditempuh dan memiliki nilai.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[760px]">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-3.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={isAllEligibleSelected}
                      onChange={handleSelectAll}
                      disabled={!isPengajuanOpen || eligibleCourses.length === 0}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                      title="Pilih semua mata kuliah non-inti yang dapat diajukan"
                    />
                  </th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Kode Mata Kuliah</th>
                  <th className="px-4 py-3.5">Nama Mata Kuliah</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">SKS</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Nilai & Masa</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Kategori</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Status Kelayakan</th>
                  <th className="px-4 py-3.5 text-center whitespace-nowrap">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedCourses.map((c) => {
                  const isInti = c.kategori_mk === 'INTI'
                  const isPolicyBlocked = Boolean(c.policyBlocked) || (c.kategori_mk !== 'INTI' && c.canDrop === false)
                  const isLocked = isInti || isPolicyBlocked
                  const isSelected = selectedCourses.some((sc) => sc.kode_mk === c.kode_mk)
                  const canSelect = !isLocked && !c.alreadyApplied && canSubmitNew

                  return (
                    <tr
                      key={c.kode_mk}
                      className={`transition ${isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'}`}
                    >
                      <td className="px-3.5 py-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!canSelect}
                          onChange={() => toggleCourseSelection(c)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-30"
                          title={
                            c.alreadyApplied
                              ? 'Mata kuliah ini sudah diajukan'
                              : isInti
                              ? 'Mata kuliah inti tidak dapat digugurkan'
                              : isPolicyBlocked
                              ? 'Tidak dapat dibebaskan sesuai kebijakan prodi'
                              : !canSubmitNew
                              ? 'Pengajuan saat ini tidak tersedia'
                              : 'Pilih mata kuliah ini'
                          }
                        />
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-800 whitespace-nowrap">{c.kode_mk}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-800">{c.nama_mk}</div>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-600 whitespace-nowrap">{c.sks} SKS</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                          {c.grade && c.grade !== '-' && c.grade !== 'BL' && c.grade !== '**' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs">
                              Nilai {c.grade}
                            </span>
                          ) : c.grade === 'BL' ? (
                            <span className="text-amber-700 font-semibold text-xs">
                              Belum Lulus
                            </span>
                          ) : (
                            <span className="text-slate-400 font-medium text-xs">
                              Belum Ada Nilai
                            </span>
                          )}
                          {c.isKesetaraan && (
                            <span
                              className="text-[11px] font-medium text-slate-500"
                              title={c.kesetaraanKet || 'Mata Kuliah Kesetaraan'}
                            >
                              ({c.kesetaraanKet || 'Kesetaraan'})
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {c.masa && c.masa !== '-' && c.masa !== 'ZZZZZ' ? (
                            <span>Masa Registrasi: {c.masa}</span>
                          ) : (
                            <span className="text-slate-400">Masa: Paket Kurikulum</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {isInti ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                            <Lock className="w-3.5 h-3.5 text-rose-500" />
                            <span>Inti</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Non-Inti</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {c.alreadyApplied ? (
                          <div className="text-[11px] font-bold text-blue-700 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Sudah Diajukan ({c.existingSubmissionNumber})</span>
                          </div>
                        ) : isInti ? (
                          <div className="text-[11px] text-rose-600 font-semibold flex items-center gap-1.5">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Tidak Dapat Digugurkan (Mata Kuliah Inti)</span>
                          </div>
                        ) : isPolicyBlocked ? (
                          <div className="text-[11px] text-amber-700 font-semibold flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Tidak dapat diajukan sesuai ketentuan Program Studi</span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Dapat Diajukan</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        {c.alreadyApplied ? (
                          <Link
                            href="/portal-mahasiswa/riwayat"
                            className="px-3 py-1.5 rounded-xl border border-blue-200 text-blue-700 hover:bg-blue-50 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                          >
                            <span>Lihat Status</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        ) : isLocked ? (
                          <span
                            className="inline-flex items-center justify-center gap-1 text-slate-400 text-xs font-medium cursor-not-allowed"
                            title={c.dropIneligibleReason || 'Mata kuliah ini tidak dapat digugurkan'}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Terkunci</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => handleOpenApplySingle(c)}
                            disabled={!canSubmitNew}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-sm transition-all ${
                              canSubmitNew
                                ? 'bg-[#002B49] hover:bg-[#003B64] text-white active:scale-95'
                                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Pilih & Ajukan</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && filteredCourses.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalItems={filteredCourses.length}
            pageSize={pageSize}
            onPageChange={(p) => setCurrentPage(p)}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            pageSizeOptions={[10, 20, 50]}
          />
        )}
      </div>

      {/* Floating Action Bar untuk Pemilihan Multi Mata Kuliah */}
      {/* Floating Action Bar for Multi-Selection */}
      {mounted && selectedCourses.length > 0 && createPortal(
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[99990] bg-slate-900/95 backdrop-blur-md text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700/80 flex items-center gap-4 max-w-xl w-[92%] sm:w-auto">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-xl bg-blue-600 text-white font-black text-xs flex items-center justify-center shadow">
              {selectedCourses.length}
            </span>
            <div className="text-xs">
              <div className="font-bold">{selectedCourses.length} Mata Kuliah Dipilih</div>
              <div className="text-[11px] text-slate-400">Total {totalSelectedSks} SKS</div>
            </div>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setSelectedCourses([])}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleOpenApplyBatch}
              disabled={!canSubmitNew}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm ${
                canSubmitNew
                  ? 'bg-blue-600 hover:bg-blue-500 text-white active:scale-95'
                  : 'bg-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              Ajukan Pengguguran ({selectedCourses.length} MK)
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL PENGAJUAN */}
      {mounted && showApplyModal && selectedCourses.length > 0 && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submitting) setShowApplyModal(false)
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-200 my-auto max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-2xl bg-blue-50 text-blue-600">
                  <BookX className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Formulir Pengajuan Pengguguran {selectedCourses.length > 1 ? `(${selectedCourses.length} Mata Kuliah)` : ''}
                  </h3>
                  <p className="text-xs text-slate-500">Lengkapi alasan pengajuan dan tanda tangan untuk pengajuan pengguguran</p>
                </div>
              </div>
              <button
                onClick={() => setShowApplyModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPengajuan} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto">
              {submitError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                {/* Kolom Kiri: Identitas, Daftar Mata Kuliah, & Alasan */}
                <div className="space-y-4">
                  {/* Data Mahasiswa (Otomatis) */}
                  <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#002B49] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
                      {cleanStudentName(student?.name).charAt(0).toUpperCase() || 'M'}
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-[10px] text-slate-400 uppercase tracking-wider block">
                        Identitas Pengaju
                      </span>
                      <div className="font-bold text-slate-900 text-sm truncate">
                        {cleanStudentName(student?.name)
                          .toLowerCase()
                          .replace(/\b\w/g, (ch) => ch.toUpperCase())}
                      </div>
                      <div className="text-xs text-slate-600">
                        NIM <span className="font-semibold text-slate-800">{student?.nim}</span> &bull; {student?.prodi}
                      </div>
                    </div>
                  </div>

                  {/* Data Mata Kuliah yang Dipilih */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px] text-slate-700">
                        Mata Kuliah Diajukan ({selectedCourses.length} MK &bull; {totalSelectedSks} SKS)
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Non-Inti
                      </span>
                    </div>

                    <div className="max-h-48 overflow-y-auto bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-100 shadow-xs">
                      {selectedCourses.map((c) => {
                        const cleanName = (c.nama_mk || '').replace(/\s*\([^)]*\)/g, '').trim()
                        return (
                          <div
                            key={c.kode_mk}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="font-semibold text-slate-900 text-xs leading-snug">
                                <span className="text-[#002B49] font-bold">{c.kode_mk}</span> &ndash; {cleanName}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                <span>{c.sks} SKS</span>
                                {c.grade && c.grade !== '-' && (
                                  <>
                                    <span className="text-slate-300">&bull;</span>
                                    <span className="font-semibold text-emerald-700">Nilai {c.grade}</span>
                                  </>
                                )}
                                {c.masa && c.masa !== '-' && (
                                  <>
                                    <span className="text-slate-300">&bull;</span>
                                    <span>Masa {c.masa}</span>
                                  </>
                                )}
                                {c.isKesetaraan && (
                                  <>
                                    <span className="text-slate-300">&bull;</span>
                                    <span className="text-slate-600 font-medium">{c.kesetaraanKet || 'Kesetaraan'}</span>
                                  </>
                                )}
                              </div>
                            </div>
                            {selectedCourses.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSelectedCourses((prev) => prev.filter((item) => item.kode_mk !== c.kode_mk))}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                                title="Hapus mata kuliah ini dari pengajuan"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Input Alasan */}
                  <div>
                    <label className="block font-bold text-slate-700 text-xs mb-1.5">
                      Alasan Pengajuan Pengguguran <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Tuliskan alasan pengajuan pengguguran mata kuliah..."
                      value={alasan}
                      onChange={(e) => setAlasan(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white focus:border-[#002B49] focus:ring-2 focus:ring-[#002B49]/15 focus:outline-none transition"
                    />
                  </div>
                </div>

                {/* Kolom Kanan: Tanda Tangan, Template & Upload Surat, Lampiran */}
                <div className="space-y-4">
                  {/* Tanda Tangan Digital */}
                  <SignaturePad value={signatureData} onChange={setSignatureData} />

                  {/* Pratinjau Surat Permohonan */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-800 text-xs">Surat Permohonan</div>
                        <div className="text-[11px] text-slate-500">
                          Periksa kembali rincian surat permohonan Anda sebelum pengajuan dikirim.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTemplateModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition shrink-0"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Lihat Surat</span>
                      </button>
                    </div>
                    {(!signatureData || !suratUtDaerah.trim() || !suratKota.trim() || !(suratMasaRegistrasi || activePeriode?.semester || '').trim()) && (
                      <div className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {[
                            !signatureData && 'Tanda tangan belum dibubuhkan',
                            (!suratUtDaerah.trim() ||
                              !suratKota.trim() ||
                              !(suratMasaRegistrasi || activePeriode?.semester || '').trim()) &&
                              `Bagian ${[
                                !suratUtDaerah.trim() && 'UT Daerah',
                                !(suratMasaRegistrasi || activePeriode?.semester || '').trim() && 'Masa Registrasi',
                                !suratKota.trim() && 'Kota',
                              ]
                                .filter(Boolean)
                                .join(', ')} pada surat belum lengkap`,
                          ]
                            .filter(Boolean)
                            .join(' dan ')}{' '}
                          sebelum pengajuan dapat dikirim.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Berkas Pendukung Tambahan (Opsional) */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div>
                      <div className="font-bold text-slate-800 text-xs">Berkas Pendukung Tambahan (Opsional)</div>
                      <div className="text-[11px] text-slate-500">
                        Unggah LKAM atau berkas pendukung lainnya jika ada (format PDF, maks. 2 MB).
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer font-semibold transition">
                        <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                        <span>{lampiranNama ? `Terpilih: ${lampiranNama}` : 'Unggah Berkas Pendukung (PDF)'}</span>
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          onChange={handleFileUploadLampiran}
                          className="hidden"
                        />
                      </label>
                      {lampiranNama && (
                        <button
                          type="button"
                          onClick={() => {
                            setLampiranUrl('')
                            setLampiranNama('')
                          }}
                          className="px-2.5 py-2 rounded-xl text-rose-600 hover:bg-rose-50 font-semibold transition"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold transition text-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !signatureData ||
                    !suratUtDaerah.trim() ||
                    !suratKota.trim() ||
                    !(suratMasaRegistrasi || activePeriode?.semester || '').trim()
                  }
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    Kirim Pengajuan {selectedCourses.length > 1 ? `(${selectedCourses.length} MK) ` : ''}ke Program Studi
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      {/* MODAL KONFIRMASI KURANG SKS (IYA / TIDAK) */}
      {mounted && showLessSksConfirm && createPortal(
        <div
          className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/70 backdrop-blur-sm flex items-center justify-center z-[9999999] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-50 text-amber-600 shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Peringatan Ketentuan SKS Prodi</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Total SKS Anda saat ini (<strong>{totalSksDitempuh} SKS</strong>) atau sisa SKS setelah pengguguran (
                  <strong>{Math.max(0, totalSksDitempuh - totalSelectedSks)} SKS</strong>) kurang dari ketentuan minimal Program Studi{' '}
                  <strong>{prodiPolicy?.prodiName}</strong> (<strong>{prodiPolicy?.minSks} SKS</strong>).
                </p>
                <p className="text-xs font-semibold text-slate-800 mt-2">
                  Apakah Anda tetap ingin melanjutkan pengajuan pengguguran ini?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setShowLessSksConfirm(false)}
                disabled={submitting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                Tidak, Batal
              </button>
              <button
                type="button"
                onClick={executeSubmitPengajuan}
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Iya, Tetap Ajukan</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL TEMPLATE SURAT */}
      {mounted && showTemplateModal && student && createPortal(
        <SuratTemplateModal
          open={showTemplateModal}
          onClose={() => setShowTemplateModal(false)}
          studentName={student.name}
          nim={student.nim}
          prodiName={student.prodi}
          utDaerah={suratUtDaerah}
          masaRegistrasi={suratMasaRegistrasi || activePeriode?.semester}
          kota={suratKota}
          semester={student.semester}
          ipk={student.ipk}
          totalSksDitempuh={totalSksDitempuh}
          alasan={alasan || '-'}
          courses={selectedCourses.map((c) => ({
            kodeMatkul: c.kode_mk,
            namaMatkul: c.nama_mk,
            sks: c.sks,
            grade: c.grade,
          }))}
          signatureData={signatureData}
          readOnly={false}
          onFieldsChange={({ utDaerah, masaRegistrasi, kota }) => {
            setSuratUtDaerah(utDaerah)
            setSuratMasaRegistrasi(masaRegistrasi)
            setSuratKota(kota)
          }}
        />,
        document.body
      )}
    </div>
  )
}


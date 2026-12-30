'use client'

import React, { useState, useEffect } from 'react'
import {
  User,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  BookOpen,
  Award,
} from 'lucide-react'
import { cleanStudentName, formatAcademicStatus } from '@/lib/pengguguran-utils'
import {
  getPortalCache,
  fetchPortalMe,
  fetchPortalCourses,
  PORTAL_CACHE_TTL,
} from '@/lib/portal-cache'

export default function StudentProfilePage() {
  const [student, setStudent] = useState<any>(null)
  const [totalSks, setTotalSks] = useState<number | null>(null)
  const [ipkValue, setIpkValue] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  // Password state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    const applyProfileData = (meJson: any, mkJson: any) => {
      if (meJson?.success) {
        setStudent(meJson.student)
        if (meJson.student?.ipk != null) {
          setIpkValue(Number(meJson.student.ipk))
        }
      }
      if (mkJson?.success) {
        if (mkJson.meta?.totalSksDitempuh != null) {
          setTotalSks(Number(mkJson.meta.totalSksDitempuh))
        } else if (Array.isArray(mkJson.data)) {
          const sum = mkJson.data.reduce((acc: number, c: any) => acc + (Number(c.sks) || 0), 0)
          setTotalSks(sum)
        }
        if (mkJson.student?.ipk != null) {
          setIpkValue(Number(mkJson.student.ipk))
        }
      }
    }

    const cachedMe = getPortalCache('me', PORTAL_CACHE_TTL.me)
    const cachedMk = getPortalCache('mataKuliah', PORTAL_CACHE_TTL.mataKuliah)
    if (cachedMe && cachedMk) {
      applyProfileData(cachedMe, cachedMk)
      setLoading(false)
    }

    Promise.all([fetchPortalMe(!cachedMe), fetchPortalCourses(!cachedMk)])
      .then(([meJson, mkJson]) => {
        applyProfileData(meJson, mkJson)
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false))
  }, [])

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordMsg(null)

    if (newPassword.length < 8) {
      setPasswordMsg({ type: 'error', text: 'Password baru minimal 8 karakter.' })
      return
    }

    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Konfirmasi password baru tidak cocok.' })
      return
    }

    try {
      setSavingPassword(true)
      const res = await fetch('/api/mahasiswa/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })

      const json = await res.json()

      if (!res.ok) {
        setPasswordMsg({ type: 'error', text: json.error || 'Gagal mengubah password.' })
        return
      }

      setPasswordMsg({ type: 'success', text: 'Password berhasil diperbarui!' })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      setPasswordMsg({ type: 'error', text: 'Terjadi gangguan koneksi ke server.' })
    } finally {
      setSavingPassword(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-pulse" aria-busy="true" aria-label="Memuat profil mahasiswa">
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3 pb-6 border-b border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-slate-200 shrink-0" />
            <div className="space-y-2">
              <div className="h-5 w-44 rounded bg-slate-200" />
              <div className="h-3 w-64 rounded bg-slate-100" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2">
                <div className="h-3 w-28 rounded bg-slate-200" />
                <div className="h-4 w-44 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
          <div className="h-5 w-48 rounded bg-slate-200" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="h-11 rounded-xl bg-slate-100" />
            <div className="h-11 rounded-xl bg-slate-100" />
          </div>
          <div className="h-10 w-40 rounded-xl bg-slate-200" />
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-6 border-b border-slate-100">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Profil Mahasiswa</h1>
            <p className="text-xs text-slate-500">Informasi identitas akademik dan keamanan akun Anda</p>
          </div>
        </div>

        {/* Info Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-1">
            <span className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider block">
              Nama Mahasiswa
            </span>
            <p className="font-bold text-slate-900 text-sm">{cleanStudentName(student?.name)}</p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-1">
            <span className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider block">
              Nomor Induk Mahasiswa (NIM)
            </span>
            <p className="font-bold text-slate-900 text-sm">{student?.nim}</p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-1">
            <span className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider block">
              Program Studi
            </span>
            <p className="font-bold text-slate-900 text-sm">{student?.prodi}</p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-1">
            <span className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider block">
              Status Akademik
            </span>
            {(() => {
              const statusInfo = formatAcademicStatus(student?.status)
              return (
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-700" title={statusInfo.fullText}>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{statusInfo.label}</span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">Semester {student?.semester || 1}</p>
                </div>
              )
            })()}
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider block">
                SKS Ditempuh
              </span>
              <p className="font-bold text-slate-900 text-sm">
                {totalSks !== null ? `${totalSks} SKS` : '-'}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider block">
                IPK Terakhir
              </span>
              <p className="font-bold text-slate-900 text-sm">
                {ipkValue !== null ? ipkValue.toFixed(2) : '-'}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Change Password Form */}
        <div className="pt-6 border-t border-slate-100 space-y-4">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <KeyRound className="w-4 h-4 text-amber-500" />
            <span>Pengaturan Keamanan & Ubah Password</span>
          </div>

          {passwordMsg && (
            <div
              className={`p-3.5 rounded-xl text-xs flex items-center gap-2 ${
                passwordMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {passwordMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{passwordMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-3 max-w-md text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Password Saat Ini</label>
              <input
                type="password"
                placeholder="Masukkan password saat ini (jika ada)"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Password Baru (min 8 karakter)</label>
              <input
                type="password"
                required
                placeholder="Masukkan password baru"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Konfirmasi Password Baru</label>
              <input
                type="password"
                required
                placeholder="Ulangi password baru"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-bold shadow-md transition"
            >
              {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Simpan Password Baru</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}


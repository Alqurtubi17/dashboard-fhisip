'use client'

import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  GraduationCap,
} from 'lucide-react'
import { FhisipLogo } from '@/components/ui/fhisip-logo'

export default function StudentRegisterPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isNotFhisipAlert, setIsNotFhisipAlert] = useState(false)
  const [checkingNim, setCheckingNim] = useState(false)
  const [nimPreview, setNimPreview] = useState<{ name: string; prodiName: string } | null>(null)
  const lastCheckedNimRef = useRef<string>('')
  const checkAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    document.title = 'Registrasi Akun | Portal Mahasiswa FHISIP UT'
    return () => {
      checkAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const clean = email.trim().toLowerCase()
    const atIndex = clean.indexOf('@')
    if (atIndex === -1) {
      lastCheckedNimRef.current = ''
      setNimPreview(null)
      setCheckingNim(false)
      return
    }

    const nimPart = clean.slice(0, atIndex).trim()
    if (!nimPart || nimPart.length < 5 || !/^[a-z0-9]+$/i.test(nimPart)) {
      lastCheckedNimRef.current = ''
      setNimPreview(null)
      return
    }

    if (lastCheckedNimRef.current === nimPart) return
    lastCheckedNimRef.current = nimPart

    checkAbortRef.current?.abort()
    const controller = new AbortController()
    checkAbortRef.current = controller

    setNimPreview(null)
    setCheckingNim(true)
    setErrorMessage(null)
    setIsNotFhisipAlert(false)

    fetch(`/api/mahasiswa/auth/check-nim?nim=${encodeURIComponent(nimPart)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (controller.signal.aborted) return
        if (!res.ok) {
          setErrorMessage(json.error || 'Data mahasiswa tidak memenuhi syarat pendaftaran.')
          setIsNotFhisipAlert(Boolean(json.notFhisip))
          return
        }
        if (json.found) {
          setNimPreview({ name: json.name, prodiName: json.prodiName })
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setCheckingNim(false)
      })
  }, [email])

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setIsNotFhisipAlert(false)

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !password.trim()) {
      setErrorMessage('Email Ecampus dan Password wajib diisi.')
      return
    }

    if (!cleanEmail.endsWith('@ecampus.ut.ac.id')) {
      setErrorMessage('Harap gunakan Email Ecampus resmi Universitas Terbuka (@ecampus.ut.ac.id).')
      return
    }

    if (password.length < 6) {
      setErrorMessage('Password minimal terdiri dari 6 karakter.')
      return
    }

    if (password !== confirmPassword) {
      setErrorMessage('Konfirmasi password tidak cocok dengan password yang dimasukkan.')
      return
    }

    try {
      setLoading(true)
      const res = await fetch('/api/mahasiswa/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password: password.trim(),
        }),
      })

      const json = await res.json()

      if (!res.ok) {
        setErrorMessage(json.error || 'Gagal melakukan registrasi. Silakan periksa kembali data Anda.')
        setIsNotFhisipAlert(Boolean(json.notFhisip))
        return
      }

      const detectedNim = json.nim || cleanEmail.split('@')[0]
      // Berhasil registrasi, arahkan ke halaman verifikasi email
      router.push(
        `/portal-mahasiswa/verifikasi?nim=${encodeURIComponent(detectedNim)}&email=${encodeURIComponent(
          cleanEmail
        )}&registered=1`
      )
    } catch {
      setErrorMessage('Terjadi gangguan koneksi. Silakan coba beberapa saat lagi.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#001D33] via-[#002B49] to-[#003B64] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-lg w-full">
        {/* Brand Card */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/20 p-8 sm:p-10 space-y-6">
          {/* Header */}
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <FhisipLogo className="w-16 h-16" variant="gold" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Registrasi Akun Mahasiswa
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik UT
              </p>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleRegister} className="space-y-4">
            {errorMessage && (
              <div
                className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
                  isNotFhisipAlert
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <AlertCircle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    isNotFhisipAlert ? 'text-amber-600' : 'text-rose-600'
                  }`}
                />
                <div>
                  {isNotFhisipAlert && (
                    <div className="font-bold text-amber-900 mb-0.5">Pengajuan Khusus Mahasiswa FHISIP</div>
                  )}
                  <span>{errorMessage}</span>
                </div>
              </div>
            )}

            {/* Email Ecampus */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Email Ecampus <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
                {checkingNim && (
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  </span>
                )}
                {!checkingNim && nimPreview && (
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </span>
                )}
              </div>
              {nimPreview && (
                <div className="mt-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/90 flex items-center justify-between gap-3 animate-in fade-in duration-150">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#002B49] text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {nimPreview.name.trim().charAt(0).toUpperCase() || 'M'}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {nimPreview.name
                          .toLowerCase()
                          .replace(/\b\w/g, (ch) => ch.toUpperCase())}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-600 truncate">
                        <GraduationCap className="w-3.5 h-3.5 text-[#002B49] shrink-0" />
                        <span className="truncate">{nimPreview.prodiName}</span>
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 shrink-0">FHISIP</span>
                </div>
              )}
              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                Gunakan email Ecampus Universitas Terbuka Anda. Kode verifikasi akan dikirimkan ke email tersebut untuk mengaktifkan akun.
              </p>
            </div>

            {/* Password & Confirm */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Min. 6 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    title={showPassword ? 'Sembunyikan' : 'Lihat'}
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Konfirmasi Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Ketik ulang password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || checkingNim || isNotFhisipAlert}
              className="w-full mt-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-950/20 transition duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Daftar & Kirim Kode Verifikasi</span>
                  <ArrowRight className="w-4 h-4 text-amber-400" />
                </>
              )}
            </button>
          </form>

          {/* Footer Navigation */}
          <div className="pt-2 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-500">
              Sudah memiliki akun?{' '}
              <Link
                href="/portal-mahasiswa/login"
                className="font-bold text-[#002B49] hover:text-blue-700 hover:underline"
              >
                Masuk ke Portal
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}


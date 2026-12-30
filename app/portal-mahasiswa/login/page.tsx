'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Info,
  Eye,
  EyeOff,
} from 'lucide-react'
import { FhisipLogo } from '@/components/ui/fhisip-logo'
import { clearAllPortalCache } from '@/lib/portal-cache'

function StudentLoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [unverifiedNim, setUnverifiedNim] = useState<string | null>(null)

  const isVerifiedParam = searchParams.get('verified') === '1'
  const isResetParam = searchParams.get('reset') === '1'

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setUnverifiedNim(null)

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Email Ecampus dan Password wajib diisi.')
      return
    }

    try {
      setLoading(true)
      const res = await fetch('/api/mahasiswa/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password: password.trim() }),
      })

      const json = await res.json()

      if (!res.ok) {
        setErrorMessage(json.error || 'Email Ecampus atau password tidak sesuai. Silakan periksa kembali.')
        if (json.needsVerification) {
          setUnverifiedNim(json.nim || email.trim().split('@')[0])
        }
        setLoading(false)
        return
      }

      // Berhasil login — bersihkan cache sesi sebelumnya & pertahankan status loading sampai halaman berpindah
      clearAllPortalCache()
      window.location.assign('/portal-mahasiswa/dashboard')
    } catch {
      setErrorMessage('Terjadi gangguan koneksi. Silakan coba beberapa saat lagi.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#001D33] via-[#002B49] to-[#003B64] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-md w-full">
        {/* Brand Card */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/20 p-8 sm:p-10 space-y-6">
          {/* Brand Header */}
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <FhisipLogo className="w-16 h-16" variant="gold" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Portal Mahasiswa FHISIP
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Layanan Administrasi Akademik & Pengguguran Mata Kuliah
              </p>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            {isVerifiedParam && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Email Anda telah berhasil diverifikasi! Silakan masuk ke akun Anda.</span>
              </div>
            )}

            {isResetParam && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Password berhasil diubah! Silakan masuk dengan password baru Anda.</span>
              </div>
            )}

            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col gap-2 animate-in fade-in">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
                {unverifiedNim && (
                  <Link
                    href={`/portal-mahasiswa/verifikasi?nim=${encodeURIComponent(unverifiedNim)}`}
                    className="ml-6 inline-flex items-center gap-1 text-blue-700 font-bold hover:underline text-[11px]"
                  >
                    <span>Verifikasi Email Sekarang</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
            )}

            {/* Input Email Ecampus */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Email Ecampus
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  placeholder="Masukkan email ecampus Anda"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>
            </div>

            {/* Input Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Password
                </label>
                <Link
                  href="/portal-mahasiswa/lupa-password"
                  className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 hover:underline"
                >
                  Lupa Password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Masukkan password Anda"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition p-1 rounded-lg focus:outline-none"
                  title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4 text-slate-600" />
                  ) : (
                    <Eye className="w-4 h-4 text-slate-400 hover:text-slate-600" />
                  )}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-950/20 transition duration-150"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Masuk ke Portal</span>
                  <ArrowRight className="w-4 h-4 text-amber-400" />
                </>
              )}
            </button>
          </form>

          {/* Registrasi Link */}
          <div className="pt-2 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-600">
              Belum memiliki akun mahasiswa?{' '}
              <Link
                href="/portal-mahasiswa/registrasi"
                className="font-bold text-[#002B49] hover:text-blue-700 hover:underline"
              >
                Registrasi Akun Baru
              </Link>
            </p>
          </div>

          {/* Guide Card */}
          <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-[11px] text-amber-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-amber-800">
              <Info className="w-3.5 h-3.5" />
              <span>Petunjuk Akses Mahasiswa</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Bagi mahasiswa baru, silakan lakukan{' '}
              <Link href="/portal-mahasiswa/registrasi" className="font-bold text-amber-900 underline">
                Registrasi
              </Link>{' '}
              dan verifikasi email terlebih dahulu. Jika lupa password, Anda dapat menggunakan menu{' '}
              <Link href="/portal-mahasiswa/lupa-password" className="font-bold text-amber-900 underline">
                Lupa Password
              </Link>{' '}
              untuk memulihkan akses melalui email terdaftar.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function StudentLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-br from-[#001D33] via-[#002B49] to-[#003B64] flex items-center justify-center p-4 sm:p-6 lg:p-8">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 sm:p-10 space-y-6 animate-pulse">
            <div className="flex flex-col items-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-slate-200" />
              <div className="h-5 w-48 rounded bg-slate-200" />
              <div className="h-3 w-64 rounded bg-slate-100" />
            </div>
            <div className="space-y-4">
              <div className="h-11 rounded-xl bg-slate-100" />
              <div className="h-11 rounded-xl bg-slate-100" />
              <div className="h-11 rounded-xl bg-slate-200" />
            </div>
          </div>
        </div>
      }
    >
      <StudentLoginContent />
    </Suspense>
  )
}

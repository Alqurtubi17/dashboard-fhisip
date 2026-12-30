'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  Lock,
  ArrowRight,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Eye,
  EyeOff,
  User,
  ShieldCheck,
  KeyRound,
  RotateCw,
} from 'lucide-react'

function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const tokenParam = searchParams.get('token') || ''
  const nimParam = searchParams.get('nim') || ''
  const emailMaskedParam = searchParams.get('emailMasked') || ''

  const [nim, setNim] = useState(nimParam)
  const [token, setToken] = useState(tokenParam)
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const handleResendOtp = async () => {
    if (!nim.trim() || cooldown > 0 || resending) return
    setErrorMessage(null)
    setResendMessage(null)
    try {
      setResending(true)
      const res = await fetch('/api/mahasiswa/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: nim.trim() }),
      })
      const json = await res.json()
      if (!res.ok) {
        setErrorMessage(json.error || 'Gagal mengirim ulang kode OTP.')
        if (json.cooldownSeconds) setCooldown(json.cooldownSeconds)
        return
      }
      setCooldown(60)
      setResendMessage(json.message || 'Kode verifikasi baru telah dikirimkan ke email Anda.')
    } catch {
      setErrorMessage('Gagal menghubungi server pengiriman email.')
    } finally {
      setResending(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (newPassword.length < 6) {
      setErrorMessage('Password baru minimal terdiri dari 6 karakter.')
      return
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Konfirmasi password tidak cocok dengan password baru.')
      return
    }

    if (!token && (!otp || !nim)) {
      setErrorMessage('Kode OTP dan NIM wajib diisi.')
      return
    }

    try {
      setLoading(true)
      const res = await fetch('/api/mahasiswa/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token.trim() || undefined,
          otp: otp.trim() || undefined,
          nim: nim.trim() || undefined,
          newPassword: newPassword.trim(),
        }),
      })

      const json = await res.json()

      if (!res.ok) {
        setErrorMessage(json.error || 'Gagal mengatur ulang password. Silakan periksa kembali data Anda.')
        return
      }

      setIsSuccess(true)
      setSuccessMessage(json.message || 'Password akun Anda berhasil diperbarui!')
    } catch {
      setErrorMessage('Terjadi kesalahan jaringan saat memproses reset password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#001D33] via-[#002B49] to-[#003B64] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/20 p-8 sm:p-10 space-y-6">
          {/* Header */}
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              {isSuccess ? (
                <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shadow-inner">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shadow-inner">
                  <KeyRound className="w-8 h-8 text-[#002B49]" />
                </div>
              )}
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {isSuccess ? 'Password Berhasil Diperbarui!' : 'Atur Ulang Password'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {isSuccess
                  ? 'Gunakan password baru Anda untuk masuk ke Portal Mahasiswa.'
                  : 'Silakan buat password baru yang aman untuk akun Anda.'}
              </p>
            </div>
          </div>

          {/* Sukses State */}
          {isSuccess ? (
            <div className="space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-xs text-emerald-800 leading-relaxed text-center">
                {successMessage}
              </div>

              <Link
                href="/portal-mahasiswa/login"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-950/20 transition duration-150"
              >
                <span>Masuk Sekarang</span>
                <ArrowRight className="w-4 h-4 text-amber-400" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {emailMaskedParam && !token && (
                <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs leading-relaxed">
                  Kode verifikasi telah dikirimkan ke email{' '}
                  <strong className="font-semibold text-blue-950">{emailMaskedParam}</strong>.
                </div>
              )}

              {errorMessage && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col gap-1.5 animate-in fade-in">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                  {token && (
                    <Link
                      href="/portal-mahasiswa/lupa-password"
                      className="ml-6 text-blue-700 font-bold hover:underline text-[11px]"
                    >
                      Minta Tautan Reset Baru &rarr;
                    </Link>
                  )}
                </div>
              )}

              {resendMessage && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{resendMessage}</span>
                </div>
              )}

              {/* Jika token TIDAK ada di URL, tampilkan input NIM dan OTP */}
              {!token && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      NIM Mahasiswa
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        placeholder="Contoh: 048143543"
                        value={nim}
                        onChange={(e) => setNim(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-mono bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 text-center">
                      Kode Verifikasi (6 Angka dari Email)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      autoFocus
                      placeholder="Contoh: 654321"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      className="w-full text-center py-2.5 rounded-xl border-2 border-slate-200 text-lg font-mono font-black tracking-widest bg-slate-50/50 focus:bg-white focus:border-[#002B49] focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition"
                    />
                  </div>
                </>
              )}

              {/* Password Baru */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Password Baru
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Min. 6 karakter"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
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

              {/* Konfirmasi Password Baru */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Ketik ulang password baru"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-950/20 transition duration-150"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Simpan Password Baru</span>
                    <ArrowRight className="w-4 h-4 text-amber-400" />
                  </>
                )}
              </button>

              {!token && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={!nim.trim() || cooldown > 0 || resending}
                    className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                      !nim.trim() || cooldown > 0 || resending
                        ? 'text-slate-400 cursor-not-allowed'
                        : 'text-blue-700 hover:text-blue-800 hover:underline'
                    }`}
                  >
                    {resending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Mengirim ulang kode...</span>
                      </>
                    ) : cooldown > 0 ? (
                      <span>Kirim ulang kode dalam {cooldown} detik</span>
                    ) : (
                      <>
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Kirim Ulang Kode Verifikasi</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="pt-2 text-center">
                <Link
                  href="/portal-mahasiswa/login"
                  className="text-xs text-slate-500 hover:text-slate-800 font-medium"
                >
                  &larr; Batalkan & Kembali ke Login
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default function StudentResetPasswordPage() {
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
      <ResetPasswordContent />
    </Suspense>
  )
}


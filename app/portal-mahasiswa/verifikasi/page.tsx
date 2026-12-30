'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  MailCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  RotateCw,
  User,
  ShieldCheck,
} from 'lucide-react'
import { FhisipLogo } from '@/components/ui/fhisip-logo'

function VerificationContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const tokenParam = searchParams.get('token') || ''
  const nimParam = searchParams.get('nim') || ''
  const emailParam = searchParams.get('email') || ''
  const registeredParam = searchParams.get('registered') === '1'

  const [nim, setNim] = useState(nimParam)
  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [verifyingToken, setVerifyingToken] = useState(Boolean(tokenParam))
  const [isSuccess, setIsSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [resendInfo, setResendInfo] = useState<string | null>(null)

  // Resend cooldown
  const [cooldown, setCooldown] = useState(0)
  const [resending, setResending] = useState(false)

  // Cooldown timer countdown
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  // Verifikasi otomatis jika token diklik dari tautan email
  useEffect(() => {
    if (!tokenParam) return

    let isMounted = true

    const verifyWithToken = async () => {
      try {
        setVerifyingToken(true)
        setErrorMessage(null)

        const res = await fetch('/api/mahasiswa/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tokenParam }),
        })

        const json = await res.json()

        if (!isMounted) return

        if (!res.ok) {
          setErrorMessage(json.error || 'Tautan verifikasi tidak valid atau telah kedaluwarsa.')
          setVerifyingToken(false)
          return
        }

        setIsSuccess(true)
        setSuccessMessage(json.message || 'Email Anda berhasil diverifikasi!')
      } catch {
        if (isMounted) {
          setErrorMessage('Gagal menghubungi server verifikasi. Silakan coba lagi.')
          setVerifyingToken(false)
        }
      } finally {
        if (isMounted) setVerifyingToken(false)
      }
    }

    verifyWithToken()

    return () => {
      isMounted = false
    }
  }, [tokenParam])

  // Verifikasi manual via input OTP 6-digit
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!nim.trim() || !otp.trim()) {
      setErrorMessage('NIM dan 6-digit Kode OTP wajib diisi.')
      return
    }

    try {
      setLoading(true)
      const res = await fetch('/api/mahasiswa/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nim: nim.trim(), otp: otp.trim() }),
      })

      const json = await res.json()

      if (!res.ok) {
        setErrorMessage(json.error || 'Kode OTP tidak cocok atau telah kedaluwarsa.')
        return
      }

      setIsSuccess(true)
      setSuccessMessage(json.message || 'Email Anda berhasil diverifikasi!')
    } catch {
      setErrorMessage('Terjadi kesalahan jaringan saat verifikasi. Silakan coba sesaat lagi.')
    } finally {
      setLoading(false)
    }
  }

  // Kirim ulang OTP
  const handleResend = async () => {
    if (!nim.trim() || cooldown > 0 || resending) return
    setErrorMessage(null)
    setResendInfo(null)
    try {
      setResending(true)
      const res = await fetch('/api/mahasiswa/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nim: nim.trim() }),
      })

      const json = await res.json()

      if (!res.ok) {
        setErrorMessage(json.error || 'Gagal mengirim ulang kode verifikasi.')
        if (json.cooldownSeconds) setCooldown(json.cooldownSeconds)
        return
      }

      setCooldown(60)
      setResendInfo('Kode verifikasi baru telah dikirimkan ke email Anda.')
    } catch {
      setErrorMessage('Gagal menghubungi server pengiriman email.')
    } finally {
      setResending(false)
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
                <div className="w-16 h-16 rounded-3xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shadow-inner">
                  <MailCheck className="w-9 h-9 text-[#002B49]" />
                </div>
              )}
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {isSuccess ? 'Akun Berhasil Aktif!' : 'Verifikasi Alamat Email'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {isSuccess
                  ? 'Email Anda telah terverifikasi dan akun siap digunakan.'
                  : 'Langkah terakhir untuk mengaktifkan akun Portal Mahasiswa FHISIP'}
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
                <span>Masuk ke Portal Mahasiswa</span>
                <ArrowRight className="w-4 h-4 text-amber-400" />
              </Link>
            </div>
          ) : verifyingToken ? (
            /* Loading State verifikasi token link */
            <div className="py-8 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#002B49] mx-auto" />
              <p className="text-xs font-semibold text-slate-600">
                Memverifikasi tautan aktivasi email Anda...
              </p>
            </div>
          ) : (
            /* Form input OTP */
            <div className="space-y-4">
              {registeredParam && emailParam && (
                <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs leading-relaxed">
                  Kode verifikasi OTP 6-digit telah dikirimkan ke email{' '}
                  <strong className="font-semibold text-blue-950">{emailParam}</strong>. Silakan
                  periksa kotak masuk atau folder spam Anda.
                </div>
              )}

              {errorMessage && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {resendInfo && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{resendInfo}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    NIM Mahasiswa
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Masukkan NIM Anda"
                      value={nim}
                      onChange={(e) => setNim(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-mono bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 text-center">
                    Kode Verifikasi (6 Angka)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    autoFocus
                    placeholder="Contoh: 123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full text-center py-3 rounded-xl border-2 border-slate-200 text-xl font-mono font-black tracking-widest bg-slate-50/50 focus:bg-white focus:border-[#002B49] focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition"
                  />
                  <p className="text-[11px] text-slate-400 text-center mt-1">
                    Masukkan 6 angka yang dikirimkan ke email Anda.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#002B49] hover:bg-[#003B64] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-950/20 transition duration-150"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Verifikasi & Aktifkan Akun</span>
                      <ArrowRight className="w-4 h-4 text-amber-400" />
                    </>
                  )}
                </button>
              </form>

              {/* Kirim Ulang OTP */}
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || resending}
                  className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                    cooldown > 0 || resending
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
                      <span>Belum menerima email? Kirim Ulang</span>
                    </>
                  )}
                </button>
              </div>

              {/* Back to Login */}
              <div className="pt-3 border-t border-slate-100 text-center">
                <Link
                  href="/portal-mahasiswa/login"
                  className="text-xs text-slate-500 hover:text-slate-800 font-medium"
                >
                  &larr; Kembali ke Halaman Login
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function StudentVerificationPage() {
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
              <div className="h-12 rounded-xl bg-slate-100" />
              <div className="h-11 rounded-xl bg-slate-200" />
            </div>
          </div>
        </div>
      }
    >
      <VerificationContent />
    </Suspense>
  )
}


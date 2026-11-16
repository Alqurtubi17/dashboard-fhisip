'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  KeyRound,
  ArrowRight,
  AlertCircle,
  Loader2,
  Mail,
  HelpCircle,
  CheckCircle2,
} from 'lucide-react'
import { FhisipLogo } from '@/components/ui/fhisip-logo'

export default function StudentForgotPasswordPage() {
  const router = useRouter()
  const [identifier, setIdentifier] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Lupa Password | Portal Mahasiswa FHISIP UT'
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!identifier.trim()) {
      setErrorMessage('Nomor Induk Mahasiswa (NIM) atau Alamat Email wajib diisi.')
      return
    }

    try {
      setLoading(true)
      const res = await fetch('/api/mahasiswa/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim() }),
      })

      const json = await res.json()

      if (!res.ok) {
        setErrorMessage(json.error || 'Gagal memproses permintaan reset password.')
        return
      }

      // Berhasil, arahkan ke halaman input OTP dan password baru
      router.push(
        `/portal-mahasiswa/reset-password?nim=${encodeURIComponent(
          json.nim || identifier.trim()
        )}&emailMasked=${encodeURIComponent(json.emailMasked || '')}`
      )
    } catch {
      setErrorMessage('Terjadi gangguan jaringan server. Silakan coba sesaat lagi.')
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
              <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shadow-inner">
                <KeyRound className="w-8 h-8 text-[#002B49]" />
              </div>
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Lupa Password Akun
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Masukkan NIM atau Email terdaftar untuk menerima kode verifikasi pemulihan password.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                NIM atau Alamat Email Mahasiswa
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Contoh: 048143543 atau nama@email.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                Tautan atur ulang password dan kode OTP akan dikirimkan ke alamat email yang terhubung dengan akun Anda.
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
                  <span>Kirim Kode Reset Password</span>
                  <ArrowRight className="w-4 h-4 text-amber-400" />
                </>
              )}
            </button>
          </form>

          {/* Navigation */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <Link
              href="/portal-mahasiswa/login"
              className="text-slate-500 hover:text-slate-800 font-medium"
            >
              &larr; Masuk ke Akun
            </Link>
            <Link
              href="/portal-mahasiswa/registrasi"
              className="text-blue-700 hover:text-blue-800 font-bold hover:underline"
            >
              Daftar Akun Baru
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}


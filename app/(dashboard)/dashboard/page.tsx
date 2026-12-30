'use client'

import { useEffect, useState } from 'react'
import {
  Users,
  GraduationCap,
  BookOpen,
  Globe2,
  Award,
  UserCheck,
  Building2,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react'

type DashboardStats = {
  totalMahasiswa: number
  totalPengajar: number
  totalProdi: number
  totalTutorial: number
  totalYudisium: number
  prodiList: Array<{ code: string; name: string; count: number }>
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    totalMahasiswa: 407950,
    totalPengajar: 2842,
    totalProdi: 9,
    totalTutorial: 925,
    totalYudisium: 2056583,
    prodiList: [
      { name: 'S1 Ilmu Hukum', code: 'HKUM', count: 128450 },
      { name: 'S1 Ilmu Komunikasi', code: 'IKOM', count: 76200 },
      { name: 'S1 Administrasi Publik', code: 'ADPU', count: 68900 },
      { name: 'S1 Administrasi Bisnis', code: 'ADBI', count: 42300 },
      { name: 'S1 Ilmu Pemerintahan', code: 'IPEM', count: 31800 },
      { name: 'S1 Sosiologi', code: 'SOSI', count: 22400 },
      { name: 'S1 Sastra Inggris', code: 'SING', count: 15600 },
      { name: 'S1 Ilmu Perpustakaan', code: 'PUS', count: 12800 },
      { name: 'S1 Perpajakan', code: 'PAJAK', count: 9500 },
    ],
  })
  const [loading, setLoading] = useState(true)

  const fetchStats = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/dashboard/stats')
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.data) {
          setStats(json.data)
        }
      }
    } catch (e) {
      console.error('Failed to load live dashboard stats:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStats()

    // Read configured refresh interval from settings (localStorage)
    const saved = typeof window !== 'undefined' ? localStorage.getItem('dashboard_refresh_interval') : null
    const intervalMs = saved !== null ? parseInt(saved, 10) : 60 * 60 * 1000

    if (intervalMs > 0) {
      const interval = setInterval(fetchStats, intervalMs)
      return () => clearInterval(interval)
    }
  }, [])

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Welcome Banner UT FHISIP */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#001D33] via-[#002B49] to-[#005691] text-white p-6 sm:p-8 shadow-xl border border-white/10">
        {/* Background Decorative UT Logo Image */}
        <div className="absolute right-8 top-1/2 -translate-y-1/2 opacity-30 pointer-events-none hidden md:block w-48 h-48">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/ut-banner-bg.png"
            alt=""
            className="w-full h-full object-contain filter brightness-150"
          />
        </div>
        <div className="absolute -left-12 -bottom-12 w-48 h-48 bg-amber-400/20 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 space-y-4 max-w-3xl">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
            Fakultas Hukum, Ilmu Sosial dan Ilmu Politik
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed">
            Pusat kendali administrasi akademik dan pengelolaan layanan mahasiswa Pendidikan Tinggi Terbuka dan Jarak Jauh (PTTJJ) Universitas Terbuka.
          </p>
        </div>
      </div>

      {/* Main Academic Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Mahasiswa Terregistrasi',
            value: stats.totalMahasiswa.toLocaleString('id-ID'),
            desc: 'Mahasiswa Aktif FHISIP',
            icon: GraduationCap,
            color: 'bg-ut-navy text-amber-400',
          },
          {
            title: 'Dosen & Pengajar',
            value: stats.totalPengajar.toLocaleString('id-ID'),
            desc: 'Tutor Tuton & Tuweb',
            icon: Users,
            color: 'bg-ut-blue text-white',
          },
          {
            title: 'Program Studi',
            value: '9',
            desc: '9 Program Studi FHISIP UT',
            icon: BookOpen,
            color: 'bg-emerald-700 text-white',
          },
          {
            title: 'Layanan Tutorial Aktif',
            value: stats.totalTutorial.toLocaleString('id-ID'),
            desc: 'Mata Kuliah Aktif Ditawarkan',
            icon: UserCheck,
            color: 'bg-amber-500 text-slate-950',
          },
        ].map((item) => (
          <div key={item.title} className="card p-5 card-hover relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{item.title}</p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1">
                  {loading ? (
                    <span className="inline-block w-20 h-7 bg-slate-200 animate-pulse rounded"></span>
                  ) : (
                    item.value
                  )}
                </p>
              </div>
              <div className={`p-3 rounded-2xl ${item.color} shadow-sm`}>
                <item.icon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>{item.desc}</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            </div>
          </div>
        ))}
      </div>

      {/* Program Studi FHISIP (9 Prodi) */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-ut-blue" />
              Program Studi FHISIP UT (9 Prodi)
            </h2>
            <p className="text-xs text-slate-500">Distribusi mahasiswa terdaftar aktif per program studi FHISIP UT</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {stats.prodiList.map((p) => (
            <div
              key={p.code}
              className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-ut-blue/40 transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-ut-navy/10 text-ut-navy font-extrabold text-xs flex items-center justify-center group-hover:bg-ut-navy group-hover:text-amber-400 transition-all shrink-0">
                  {p.code}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate" title={p.name}>{p.name}</p>
                  <p className="text-xs text-slate-500">
                    {loading ? 'Memuat...' : `${p.count.toLocaleString('id-ID')} Mahasiswa`}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-ut-blue group-hover:translate-x-1 transition-all shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

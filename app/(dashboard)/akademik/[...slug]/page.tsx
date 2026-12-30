import React from 'react'
import PrestasiPage from '@/app/(dashboard)/kemahasiswaan/prestasi/page'
import KebutuhanKelasPage from '@/app/(dashboard)/akademik/kelas/page'
import PengguguranPage from '@/app/(dashboard)/akademik/pengguguran/page'
import JadwalPage from '@/app/(dashboard)/akademik/jadwal/page'

export default function AkademikSubPage({ params }: { params: { slug: string[] } }) {
  const key = (params.slug?.[0] || '').toLowerCase()

  if (key === 'prestasi') return <PrestasiPage />
  if (key === 'kelas') return <KebutuhanKelasPage />
  if (key === 'pengguguran') return <PengguguranPage />
  if (key === 'jadwal') return <JadwalPage />

  const pageTitle = params.slug ? params.slug.join(' / ').toUpperCase() : 'AKADEMIK'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">Modul Akademik: {pageTitle}</h1>
        <p className="text-slate-500 text-sm">Halaman pengelolaan sub-modul akademik ({params.slug?.join('/')})</p>
      </div>

      <div className="card p-6 text-sm text-slate-600 space-y-3">
        <p className="font-medium text-slate-800">Status Sub-Modul: Terkoneksi</p>
        <p>
          Sub-modul <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-primary">/akademik/{params.slug?.join('/')}</span> aktif dan siap digunakan.
        </p>
      </div>
    </div>
  )
}

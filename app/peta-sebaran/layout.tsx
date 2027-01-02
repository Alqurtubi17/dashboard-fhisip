import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Peta Sebaran Mahasiswa UT Daerah | Universitas Terbuka',
  description:
    'Pemetaan interaktif 3D sebaran mahasiswa aktif, non-aktif, dan tagihan registrasi belum terbayar per UT Daerah di seluruh Indonesia.',
}

export default function PetaSebaranStandaloneLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <>{children}</>
}

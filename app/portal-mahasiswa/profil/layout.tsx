import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { absolute: 'Profil Saya | Portal Mahasiswa FHISIP' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}


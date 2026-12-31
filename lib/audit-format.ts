const EXACT_ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Masuk ke Sistem',
  LOGOUT: 'Keluar dari Sistem',
  UBAH_URUTAN_MENU: 'Mengubah Urutan Menu',
  UPDATE_MAINTENANCE_MODE: 'Mengubah Status Pemeliharaan Sistem',
}

const PREFIX_ACTION_LABELS: Array<[string, string]> = [
  ['TAMBAH_MENU:', 'Menambah Menu'],
  ['EDIT_MENU:', 'Memperbarui Menu'],
  ['HAPUS_MENU:', 'Menghapus Menu'],
  ['TAMBAH_ROLE:', 'Menambah Peran'],
  ['EDIT_ROLE:', 'Memperbarui Peran'],
  ['HAPUS_ROLE:', 'Menghapus Peran'],
  ['UPDATE_PERMISSIONS:', 'Memperbarui Hak Akses Peran'],
  ['TAMBAH_USER:', 'Menambah Pengguna'],
  ['EDIT_USER:', 'Memperbarui Pengguna'],
  ['HAPUS_USER:', 'Menghapus Pengguna'],
  ['AKTIVASI_AKUN_MAHASISWA:', 'Aktivasi Akun Portal'],
  ['TAMBAH_AKUN_MAHASISWA:', 'Menambah Akun Portal'],
  ['EDIT_AKUN_MAHASISWA:', 'Memperbarui Akun Portal'],
  ['HAPUS_AKUN_MAHASISWA:', 'Menghapus Akun Portal'],
  ['HAPUS_AKSES_PORTAL_MAHASISWA:', 'Menghapus Akses Portal'],
  ['MAHASISWA_SUBMIT_PENGGUGURAN:', 'Pengajuan Pengguguran Mahasiswa'],
]

/**
 * Mengubah kode aksi internal menjadi kalimat yang mudah dibaca pengguna.
 */
export function formatAuditActionLabel(rawAction: string): string {
  const trimmed = (rawAction || '').trim()
  if (!trimmed) return 'Aktivitas Sistem'

  const upper = trimmed.toUpperCase()
  if (EXACT_ACTION_LABELS[upper]) {
    return EXACT_ACTION_LABELS[upper]
  }

  for (const [prefix, label] of PREFIX_ACTION_LABELS) {
    if (upper.startsWith(prefix)) {
      const detail = trimmed.slice(prefix.length).trim()
      return detail ? `${label}: ${detail}` : label
    }
  }

  // Fallback: ubah SNAKE_CASE menjadi kalimat biasa
  const colonIdx = trimmed.indexOf(':')
  if (colonIdx > 0) {
    const head = trimmed
      .slice(0, colonIdx)
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
    const tail = trimmed.slice(colonIdx + 1).trim()
    return tail ? `${head}: ${tail}` : head
  }

  if (/^[A-Z0-9_]+$/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  }

  return trimmed
}


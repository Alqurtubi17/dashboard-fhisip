import { StatusPengguguran } from '@prisma/client'

/**
 * Menghitung status induk PengajuanPengguguran berdasarkan status seluruh item mata kuliah di dalamnya.
 */
export function computeParentStatus(itemStatuses: string[]): StatusPengguguran {
  if (itemStatuses.some((s) => s === 'MENUNGGU_VERIFIKASI_PRODI')) {
    return 'MENUNGGU_VERIFIKASI_PRODI'
  }
  if (itemStatuses.some((s) => s === 'DISETUJUI_PRODI')) {
    return 'DISETUJUI_PRODI'
  }
  if (itemStatuses.some((s) => s === 'DISETUJUI_AKADEMIK')) {
    return 'DISETUJUI_AKADEMIK'
  }
  if (itemStatuses.some((s) => s === 'DITOLAK_AKADEMIK')) {
    return 'DITOLAK_AKADEMIK'
  }
  return 'DITOLAK_PRODI'
}

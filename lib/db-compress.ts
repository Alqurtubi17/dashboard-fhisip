import zlib from 'zlib'

const GZIP_PREFIX = 'gz:'

/**
 * Mengompres string panjang (misalnya base64 surat atau tanda tangan) dengan gzip
 * sebelum disimpan ke PostgreSQL untuk efisiensi penyimpanan.
 */
export function compressText(value?: string | null): string | null {
  if (!value) return null
  if (value.startsWith(GZIP_PREFIX) || value.length < 256) {
    return value
  }
  try {
    const compressed = zlib.gzipSync(Buffer.from(value, 'utf-8'), { level: 9 })
    const encoded = `${GZIP_PREFIX}${compressed.toString('base64')}`
    return encoded.length < value.length ? encoded : value
  } catch {
    return value
  }
}

/**
 * Mendekompresi string yang diawali prefix `gz:` secara transparan saat dibaca.
 */
export function decompressText(value?: string | null): string | null {
  if (!value) return null
  if (!value.startsWith(GZIP_PREFIX)) {
    return value
  }
  try {
    const raw = Buffer.from(value.slice(GZIP_PREFIX.length), 'base64')
    return zlib.gunzipSync(raw).toString('utf-8')
  } catch {
    return value
  }
}

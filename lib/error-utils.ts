/**
 * Mengembalikan pesan kesalahan yang aman dan mudah dipahami pengguna.
 * Pesan teknis (Prisma, jaringan, stack trace, atau pesan terlalu panjang)
 * diganti dengan pesan umum yang sopan dan profesional.
 */
export function getSafeErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const msg = raw.trim()
  if (!msg) return fallback

  const lower = msg.toLowerCase()
  const isTechnical =
    lower.includes('prisma') ||
    lower.includes('invalid `') ||
    lower.includes('unknown argument') ||
    lower.includes('invocation') ||
    lower.includes('unique constraint') ||
    lower.includes('foreign key') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('enotfound') ||
    lower.includes('fetch failed') ||
    lower.includes('networkerror') ||
    lower.includes('syntaxerror') ||
    lower.includes('unexpected token') ||
    lower.includes('cannot read properties') ||
    msg.length > 160

  return isTechnical ? fallback : msg
}

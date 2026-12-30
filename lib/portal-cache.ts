const CACHE_PREFIX = 'fhisip_portal_cache_v1:'

export const PORTAL_CACHE_TTL = {
  me: 5 * 60 * 1000, // 5 menit
  mataKuliah: 10 * 60 * 1000, // 10 menit
  submissions: 2 * 60 * 1000, // 2 menit
}

const memoryCache = new Map<string, { ts: number; data: any }>()
const inFlightRequests = new Map<string, Promise<any>>()

export function getPortalCache<T = any>(key: string, ttlMs: number): T | null {
  const mem = memoryCache.get(key)
  if (mem) {
    if (Date.now() - mem.ts < ttlMs) return mem.data as T
    memoryCache.delete(key)
  }

  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts < ttlMs) {
      memoryCache.set(key, parsed)
      return parsed.data as T
    }
    sessionStorage.removeItem(`${CACHE_PREFIX}${key}`)
  } catch {
    // ignore storage errors
  }
  return null
}

export function setPortalCache<T = any>(key: string, data: T): void {
  const entry = { ts: Date.now(), data }
  memoryCache.set(key, entry)
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(entry))
  } catch {
    // ignore quota/private-mode errors
  }
}

export function invalidatePortalPengguguranCache(): void {
  for (const key of Array.from(memoryCache.keys())) {
    if (key === 'me' || key === 'mataKuliah' || key.startsWith('pengguguran:')) {
      memoryCache.delete(key)
    }
  }
  if (typeof window === 'undefined') return
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i)
      if (!k) continue
      if (
        k === `${CACHE_PREFIX}me` ||
        k === `${CACHE_PREFIX}mataKuliah` ||
        k.startsWith(`${CACHE_PREFIX}pengguguran:`)
      ) {
        sessionStorage.removeItem(k)
      }
    }
  } catch {
    // ignore
  }
}

export function clearAllPortalCache(): void {
  memoryCache.clear()
  inFlightRequests.clear()
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem('pm_student_header')
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i)
      if (k && k.startsWith(CACHE_PREFIX)) {
        sessionStorage.removeItem(k)
      }
    }
  } catch {
    // ignore
  }
}

async function deduplicatedFetchJson(key: string, url: string): Promise<any> {
  const existing = inFlightRequests.get(key)
  if (existing) return existing

  const promise = fetch(url, { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return { success: false, status: res.status }
      return res.json()
    })
    .finally(() => {
      inFlightRequests.delete(key)
    })

  inFlightRequests.set(key, promise)
  return promise
}

export async function fetchPortalMe(force = false): Promise<any> {
  if (!force) {
    const cached = getPortalCache('me', PORTAL_CACHE_TTL.me)
    if (cached) return cached
  }
  const json = await deduplicatedFetchJson('me', '/api/mahasiswa/me')
  if (json?.success) {
    setPortalCache('me', json)
  }
  return json
}

export async function fetchPortalCourses(force = false): Promise<any> {
  if (!force) {
    const cached = getPortalCache('mataKuliah', PORTAL_CACHE_TTL.mataKuliah)
    if (cached) return cached
  }
  const json = await deduplicatedFetchJson('mataKuliah', '/api/mahasiswa/mata-kuliah')
  if (json?.success) {
    setPortalCache('mataKuliah', json)
  }
  return json
}

export function prefetchPortalData(): void {
  if (typeof window === 'undefined') return
  if (!getPortalCache('mataKuliah', PORTAL_CACHE_TTL.mataKuliah)) {
    void fetchPortalCourses(false).catch(() => {})
  }
}


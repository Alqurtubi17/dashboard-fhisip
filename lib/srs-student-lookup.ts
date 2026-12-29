import { prisma } from '@/lib/prisma'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { fetchUtApi } from '@/lib/ut-api-client'

export interface SrsStudentCheckResult {
  found: boolean
  notFhisip: boolean
  alreadyRegistered: boolean
  name: string
  prodiCode: string
  prodiName: string
}

function isNonFhisipFaculty(header: any): boolean {
  const kf = String(header?.kode_fakultas || '').trim().toUpperCase()
  const nf = String(header?.nama_fakultas || header?.fakultas || '').trim().toUpperCase()
  if (kf && kf !== '3' && kf !== 'FHISIP') return true
  if (nf && !nf.includes('FHISIP') && !nf.includes('HUKUM, ILMU SOSIAL')) return true
  return false
}

/**
 * Memeriksa data mahasiswa & validasi prodi FHISIP secara cepat melalui database lokal dan API SRS UT.
 */
export async function checkStudentSrsEligibility(nim: string): Promise<SrsStudentCheckResult> {
  const cleanNim = nim.trim()

  const existing = await prisma.mahasiswa.findUnique({
    where: { nim: cleanNim },
    select: {
      nim: true,
      name: true,
      prodi: true,
      prodiCode: true,
      isVerified: true,
      password: true,
    },
  })

  if (existing) {
    const rawProdi = existing.prodiCode || existing.prodi || ''
    const prodiInfo = rawProdi ? resolveProdiInfo(rawProdi) : null
    if (rawProdi && !prodiInfo) {
      return {
        found: true,
        notFhisip: true,
        alreadyRegistered: false,
        name: existing.name || '',
        prodiCode: existing.prodiCode || '',
        prodiName: existing.prodi || '',
      }
    }
    return {
      found: true,
      notFhisip: false,
      alreadyRegistered: Boolean(existing.isVerified && existing.password),
      name: existing.name || '',
      prodiCode: prodiInfo?.officialCode || existing.prodiCode || 'FSIH',
      prodiName: prodiInfo?.name || existing.prodi || '',
    }
  }

  try {
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000))
    const lkamRes = (await Promise.race([
      fetchUtApi('UO_Z4X_MS_ZDE', { nim: cleanNim }),
      timeoutPromise,
    ])) as Awaited<ReturnType<typeof fetchUtApi>> | null

    const header = lkamRes?.data?.data?.[0]?.header2?.[0] || lkamRes?.data?.data?.[0]?.header
    if (!header) {
      return {
        found: false,
        notFhisip: false,
        alreadyRegistered: false,
        name: '',
        prodiCode: '',
        prodiName: '',
      }
    }

    const name = String(header.nama || header.nama_mahasiswa || '').trim()
    const rawProdi = String(
      header.kode_program_studi ||
        header.nama_program_studi ||
        header.prodi ||
        header.namaprodi ||
        ''
    ).trim()
    const prodiInfo = rawProdi ? resolveProdiInfo(rawProdi) : null
    const notFhisip = isNonFhisipFaculty(header) || (Boolean(rawProdi) && !prodiInfo)

    return {
      found: true,
      notFhisip,
      alreadyRegistered: false,
      name,
      prodiCode: prodiInfo?.officialCode || '',
      prodiName: prodiInfo?.name || rawProdi,
    }
  } catch {
    return {
      found: false,
      notFhisip: false,
      alreadyRegistered: false,
      name: '',
      prodiCode: '',
      prodiName: '',
    }
  }
}

export interface SrsSuratDefaults {
  utDaerah: string
  kota: string
  masaRegistrasi: string
}

const suratDefaultsCache = new Map<string, { ts: number; data: SrsSuratDefaults }>()

function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

/**
 * Mengambil default UT Daerah, Kota, dan Masa Registrasi dari header API SRS UT (UO_Z4X_MS_ZDE)
 * untuk mengisi otomatis bagian surat permohonan pengguguran mahasiswa.
 */
export async function getStudentSrsSuratDefaults(nim: string): Promise<SrsSuratDefaults> {
  const cleanNim = nim.trim()
  const cached = suratDefaultsCache.get(cleanNim)
  if (cached && Date.now() - cached.ts < 30 * 60 * 1000) {
    return cached.data
  }

  const empty: SrsSuratDefaults = { utDaerah: '', kota: '', masaRegistrasi: '' }
  try {
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000))
    const lkamRes = (await Promise.race([
      fetchUtApi('UO_Z4X_MS_ZDE', { nim: cleanNim }),
      timeoutPromise,
    ])) as Awaited<ReturnType<typeof fetchUtApi>> | null

    const header = lkamRes?.data?.data?.[0]?.header2?.[0] || lkamRes?.data?.data?.[0]?.header
    if (!header) return empty

    const rawUtDaerah = String(
      header.nama_upbjj ||
        header.upbjj ||
        header.ut_daerah ||
        header.nama_ut_daerah ||
        ''
    ).trim()
    const cleanUtDaerah = rawUtDaerah.replace(/^\d+\s*\/\s*/, '').trim()

    const rawKota = String(
      header.nama_kabko ||
        header.kabko ||
        header.kab_kota ||
        header.kota ||
        header.nama_kota ||
        ''
    )
      .trim()
      .replace(/^(KABUPATEN|KAB\.?|KOTA)\s+/i, '')
      .trim()
    const cleanKota = rawKota
      ? rawKota === rawKota.toUpperCase()
        ? toTitleCase(rawKota)
        : rawKota
      : ''

    const masaRegistrasi = String(
      header.masa_registrasi || header.masa || header.masa_regis || ''
    ).trim()

    const result: SrsSuratDefaults = {
      utDaerah: cleanUtDaerah,
      kota: cleanKota,
      masaRegistrasi,
    }
    if (result.utDaerah || result.kota || result.masaRegistrasi) {
      suratDefaultsCache.set(cleanNim, { ts: Date.now(), data: result })
    }
    return result
  } catch {
    return empty
  }
}


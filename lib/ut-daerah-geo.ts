export type UtRegion =
  | 'Sumatera'
  | 'Jawa'
  | 'Kalimantan'
  | 'Sulawesi'
  | 'Bali & Nusa Tenggara'
  | 'Maluku & Papua'
  | 'Luar Negeri'

export interface UtDaerahGeo {
  kodeUpbjj: string
  namaUpbjj: string
  lat: number
  lng: number
  /** Opsional: geser titik tampilan bola pada gugus padat (mis. Jawa) dengan garis penunjuk ke lat/lng asli */
  displayLat?: number
  displayLng?: number
  region: UtRegion
}

export const UT_DAERAH_GEO: UtDaerahGeo[] = [
  // Sumatera
  { kodeUpbjj: '11', namaUpbjj: 'Banda Aceh', lat: 5.45, lng: 95.42, region: 'Sumatera' },
  { kodeUpbjj: '12', namaUpbjj: 'Medan', lat: 3.58, lng: 98.67, region: 'Sumatera' },
  { kodeUpbjj: '13', namaUpbjj: 'Batam', lat: 1.05, lng: 104.03, region: 'Sumatera' },
  { kodeUpbjj: '14', namaUpbjj: 'Padang', lat: -0.92, lng: 100.46, region: 'Sumatera' },
  { kodeUpbjj: '15', namaUpbjj: 'Pangkal Pinang', lat: -2.13, lng: 106.12, region: 'Sumatera' },
  { kodeUpbjj: '16', namaUpbjj: 'Pekanbaru', lat: 0.51, lng: 101.45, region: 'Sumatera' },
  { kodeUpbjj: '17', namaUpbjj: 'Jambi', lat: -1.61, lng: 103.61, region: 'Sumatera' },
  { kodeUpbjj: '18', namaUpbjj: 'Palembang', lat: -2.98, lng: 104.78, region: 'Sumatera' },
  { kodeUpbjj: '19', namaUpbjj: 'Bengkulu', lat: -3.76, lng: 102.32, region: 'Sumatera' },
  { kodeUpbjj: '20', namaUpbjj: 'Bandar Lampung', lat: -5.36, lng: 105.26, region: 'Sumatera' },

  // Jawa (gugus rapat diberi displayLat/displayLng agar bola tidak bertumpuk)
  { kodeUpbjj: '22', namaUpbjj: 'Serang', lat: -6.14, lng: 106.15, displayLat: -6.02, displayLng: 105.75, region: 'Jawa' },
  { kodeUpbjj: '21', namaUpbjj: 'Jakarta', lat: -6.21, lng: 106.85, displayLat: -5.78, displayLng: 106.88, region: 'Jawa' },
  { kodeUpbjj: '25', namaUpbjj: 'Jakarta 2', lat: -6.36, lng: 106.76, displayLat: -6.42, displayLng: 106.28, region: 'Jawa' },
  { kodeUpbjj: '23', namaUpbjj: 'Bogor', lat: -6.60, lng: 106.81, displayLat: -6.92, displayLng: 106.68, region: 'Jawa' },
  { kodeUpbjj: '24', namaUpbjj: 'Bandung', lat: -6.92, lng: 107.62, displayLat: -7.08, displayLng: 107.88, region: 'Jawa' },
  { kodeUpbjj: '41', namaUpbjj: 'Purwokerto', lat: -7.42, lng: 109.24, displayLat: -7.52, displayLng: 109.12, region: 'Jawa' },
  { kodeUpbjj: '42', namaUpbjj: 'Semarang', lat: -6.99, lng: 110.42, displayLat: -6.72, displayLng: 110.42, region: 'Jawa' },
  { kodeUpbjj: '44', namaUpbjj: 'Surakarta', lat: -7.57, lng: 110.82, displayLat: -7.45, displayLng: 111.12, region: 'Jawa' },
  { kodeUpbjj: '45', namaUpbjj: 'Yogyakarta', lat: -7.79, lng: 110.37, displayLat: -8.02, displayLng: 110.32, region: 'Jawa' },
  { kodeUpbjj: '71', namaUpbjj: 'Surabaya', lat: -7.26, lng: 112.75, displayLat: -7.02, displayLng: 112.75, region: 'Jawa' },
  { kodeUpbjj: '74', namaUpbjj: 'Malang', lat: -7.97, lng: 112.63, displayLat: -8.14, displayLng: 112.52, region: 'Jawa' },
  { kodeUpbjj: '76', namaUpbjj: 'Jember', lat: -8.18, lng: 113.67, displayLat: -8.22, displayLng: 113.85, region: 'Jawa' },

  // Bali & Nusa Tenggara
  { kodeUpbjj: '77', namaUpbjj: 'Denpasar', lat: -8.62, lng: 115.20, region: 'Bali & Nusa Tenggara' },
  { kodeUpbjj: '78', namaUpbjj: 'Mataram', lat: -8.60, lng: 116.22, region: 'Bali & Nusa Tenggara' },
  { kodeUpbjj: '79', namaUpbjj: 'Kupang', lat: -10.12, lng: 123.75, region: 'Bali & Nusa Tenggara' },

  // Kalimantan
  { kodeUpbjj: '47', namaUpbjj: 'Pontianak', lat: -0.03, lng: 109.42, region: 'Kalimantan' },
  { kodeUpbjj: '48', namaUpbjj: 'Palangka Raya', lat: -2.21, lng: 113.91, region: 'Kalimantan' },
  { kodeUpbjj: '49', namaUpbjj: 'Banjarmasin', lat: -3.22, lng: 114.66, region: 'Kalimantan' },
  { kodeUpbjj: '50', namaUpbjj: 'Samarinda', lat: -0.50, lng: 117.15, region: 'Kalimantan' },
  { kodeUpbjj: '51', namaUpbjj: 'Tarakan', lat: 3.30, lng: 117.48, region: 'Kalimantan' },

  // Sulawesi
  { kodeUpbjj: '80', namaUpbjj: 'Makassar', lat: -5.05, lng: 119.55, region: 'Sulawesi' },
  { kodeUpbjj: '81', namaUpbjj: 'Majene', lat: -3.48, lng: 119.05, region: 'Sulawesi' },
  { kodeUpbjj: '82', namaUpbjj: 'Palu', lat: -0.89, lng: 119.87, region: 'Sulawesi' },
  { kodeUpbjj: '83', namaUpbjj: 'Kendari', lat: -3.98, lng: 122.42, region: 'Sulawesi' },
  { kodeUpbjj: '84', namaUpbjj: 'Manado', lat: 1.44, lng: 124.80, region: 'Sulawesi' },
  { kodeUpbjj: '85', namaUpbjj: 'Gorontalo', lat: 0.62, lng: 123.05, region: 'Sulawesi' },

  // Maluku & Papua
  { kodeUpbjj: '86', namaUpbjj: 'Ambon', lat: -3.55, lng: 128.32, region: 'Maluku & Papua' },
  { kodeUpbjj: '89', namaUpbjj: 'Ternate', lat: 0.78, lng: 127.62, region: 'Maluku & Papua' },
  { kodeUpbjj: '10', namaUpbjj: 'Sorong', lat: -0.95, lng: 131.35, region: 'Maluku & Papua' },
  { kodeUpbjj: '87', namaUpbjj: 'Jayapura', lat: -2.65, lng: 140.55, region: 'Maluku & Papua' },

  // Luar Negeri (tidak dipetakan di peta Indonesia, masuk ringkasan keseluruhan)
  { kodeUpbjj: '90', namaUpbjj: 'Layanan Luar Negeri', lat: 1.3521, lng: 103.8198, region: 'Luar Negeri' },
]

export const UT_DAERAH_BY_CODE = new Map(UT_DAERAH_GEO.map((u) => [u.kodeUpbjj, u]))

export function normalizeUtDaerah(rawKode: string, rawNama: string): UtDaerahGeo {
  const kode = String(rawKode || '').trim().padStart(2, '0')
  const namaLower = String(rawNama || '').trim().toLowerCase()
  const known = UT_DAERAH_BY_CODE.get(kode)

  if (
    known &&
    known.kodeUpbjj !== '90' &&
    !namaLower.includes('luar negeri') &&
    !namaLower.includes('lain')
  ) {
    return known
  }

  return UT_DAERAH_BY_CODE.get('90')!
}

/**
 * Poligon kepulauan Indonesia dengan region masing-masing untuk penyorotan & pembesaran per pulau.
 */
export const INDONESIA_ISLANDS_POLYGONS: Array<{
  name: string
  region: Exclude<UtRegion, 'Luar Negeri'>
  coords: Array<[number, number]>
}> = [
  {
    name: 'Sumatera',
    region: 'Sumatera',
    coords: [
      [95.1, 5.7], [97.4, 5.2], [99.6, 3.8], [102.3, 2.0], [104.5, 0.9],
      [105.9, -1.7], [105.8, -5.9], [104.4, -5.9], [102.0, -4.0], [100.1, -0.9],
      [98.5, 1.7], [96.1, 4.1],
    ],
  },
  {
    name: 'Kepulauan Riau (Batam)',
    region: 'Sumatera',
    coords: [
      [103.6, 1.3], [104.7, 1.3], [104.7, 0.7], [103.7, 0.7],
    ],
  },
  {
    name: 'Bangka Belitung',
    region: 'Sumatera',
    coords: [
      [105.2, -1.5], [106.7, -1.6], [106.9, -2.9], [105.5, -3.0],
    ],
  },
  {
    name: 'Jawa',
    region: 'Jawa',
    coords: [
      [105.3, -6.0], [107.3, -5.95], [109.7, -6.7], [111.7, -6.65], [114.5, -7.65],
      [114.5, -8.75], [111.8, -8.35], [109.0, -7.85], [106.4, -7.45], [105.1, -6.85],
    ],
  },
  {
    name: 'Kalimantan',
    region: 'Kalimantan',
    coords: [
      [108.9, 1.9], [112.0, 1.6], [115.2, 3.8], [118.0, 4.3], [118.9, 1.2],
      [117.7, -1.2], [116.2, -3.9], [113.5, -3.6], [110.2, -3.0], [108.8, -0.4],
    ],
  },
  {
    name: 'Sulawesi',
    region: 'Sulawesi',
    coords: [
      [119.2, 1.2], [122.2, 1.1], [125.2, 1.7], [124.5, 0.3], [121.8, 0.3],
      [123.3, -1.6], [123.0, -4.4], [120.5, -5.7], [119.3, -5.5], [118.9, -3.4],
      [118.8, -1.4],
    ],
  },
  {
    name: 'Bali',
    region: 'Bali & Nusa Tenggara',
    coords: [
      [114.5, -8.1], [115.7, -8.2], [115.6, -8.9], [114.5, -8.7],
    ],
  },
  {
    name: 'Nusa Tenggara Barat (Mataram)',
    region: 'Bali & Nusa Tenggara',
    coords: [
      [115.9, -8.2], [118.9, -8.3], [119.0, -9.0], [115.9, -8.95],
    ],
  },
  {
    name: 'Nusa Tenggara Timur',
    region: 'Bali & Nusa Tenggara',
    coords: [
      [119.8, -8.3], [123.2, -8.3], [123.0, -9.0], [119.8, -8.9],
    ],
  },
  {
    name: 'Timor (Kupang)',
    region: 'Bali & Nusa Tenggara',
    coords: [
      [123.3, -9.7], [125.1, -9.1], [125.0, -9.9], [123.4, -10.5],
    ],
  },
  {
    name: 'Halmahera (Ternate)',
    region: 'Maluku & Papua',
    coords: [
      [127.2, 1.8], [128.7, 1.5], [128.6, -0.6], [127.2, -0.2],
    ],
  },
  {
    name: 'Seram & Ambon',
    region: 'Maluku & Papua',
    coords: [
      [127.7, -2.9], [130.8, -3.0], [130.6, -3.9], [127.8, -3.9],
    ],
  },
  {
    name: 'Papua',
    region: 'Maluku & Papua',
    coords: [
      [130.6, -0.5], [133.6, -0.4], [136.5, -1.3], [141.1, -2.2], [141.1, -9.1],
      [138.0, -8.2], [135.2, -4.6], [132.4, -3.2], [130.4, -1.8],
    ],
  },
]

export const REGION_CAMERA_VIEW: Record<
  Exclude<UtRegion, 'Luar Negeri'>,
  { lng: number; lat: number; distance: number }
> = {
  Sumatera: { lng: 100.8, lat: 0.1, distance: 18 },
  Jawa: { lng: 109.9, lat: -7.1, distance: 13 },
  Kalimantan: { lng: 113.8, lat: 0.4, distance: 16 },
  Sulawesi: { lng: 121.8, lat: -1.6, distance: 15 },
  'Bali & Nusa Tenggara': { lng: 119.5, lat: -9.1, distance: 15 },
  'Maluku & Papua': { lng: 134.5, lat: -3.2, distance: 19 },
}

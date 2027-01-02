export interface UtDaerahGeo {
  kodeUpbjj: string
  namaUpbjj: string
  lat: number
  lng: number
  region: 'Sumatera' | 'Jawa' | 'Kalimantan' | 'Sulawesi' | 'Bali & Nusa Tenggara' | 'Maluku & Papua' | 'Luar Negeri'
}

export const UT_DAERAH_GEO: UtDaerahGeo[] = [
  { kodeUpbjj: '11', namaUpbjj: 'Banda Aceh', lat: 5.5483, lng: 95.3238, region: 'Sumatera' },
  { kodeUpbjj: '12', namaUpbjj: 'Medan', lat: 3.5952, lng: 98.6722, region: 'Sumatera' },
  { kodeUpbjj: '13', namaUpbjj: 'Batam', lat: 1.0456, lng: 104.0305, region: 'Sumatera' },
  { kodeUpbjj: '14', namaUpbjj: 'Padang', lat: -0.9471, lng: 100.4172, region: 'Sumatera' },
  { kodeUpbjj: '15', namaUpbjj: 'Pangkal Pinang', lat: -2.1316, lng: 106.1169, region: 'Sumatera' },
  { kodeUpbjj: '16', namaUpbjj: 'Pekanbaru', lat: 0.5071, lng: 101.4478, region: 'Sumatera' },
  { kodeUpbjj: '17', namaUpbjj: 'Jambi', lat: -1.6101, lng: 103.6131, region: 'Sumatera' },
  { kodeUpbjj: '18', namaUpbjj: 'Palembang', lat: -2.9761, lng: 104.7754, region: 'Sumatera' },
  { kodeUpbjj: '19', namaUpbjj: 'Bengkulu', lat: -3.7928, lng: 102.2608, region: 'Sumatera' },
  { kodeUpbjj: '20', namaUpbjj: 'Bandar Lampung', lat: -5.3971, lng: 105.2668, region: 'Sumatera' },
  { kodeUpbjj: '21', namaUpbjj: 'Jakarta', lat: -6.2088, lng: 106.8456, region: 'Jawa' },
  { kodeUpbjj: '25', namaUpbjj: 'Jakarta 2', lat: -6.3489, lng: 106.7589, region: 'Jawa' },
  { kodeUpbjj: '22', namaUpbjj: 'Serang', lat: -6.12, lng: 106.1503, region: 'Jawa' },
  { kodeUpbjj: '23', namaUpbjj: 'Bogor', lat: -6.5971, lng: 106.806, region: 'Jawa' },
  { kodeUpbjj: '24', namaUpbjj: 'Bandung', lat: -6.9175, lng: 107.6191, region: 'Jawa' },
  { kodeUpbjj: '41', namaUpbjj: 'Purwokerto', lat: -7.4243, lng: 109.2391, region: 'Jawa' },
  { kodeUpbjj: '42', namaUpbjj: 'Semarang', lat: -6.9667, lng: 110.4167, region: 'Jawa' },
  { kodeUpbjj: '44', namaUpbjj: 'Surakarta', lat: -7.5755, lng: 110.8243, region: 'Jawa' },
  { kodeUpbjj: '45', namaUpbjj: 'Yogyakarta', lat: -7.7956, lng: 110.3695, region: 'Jawa' },
  { kodeUpbjj: '71', namaUpbjj: 'Surabaya', lat: -7.2575, lng: 112.7521, region: 'Jawa' },
  { kodeUpbjj: '74', namaUpbjj: 'Malang', lat: -7.9666, lng: 112.6326, region: 'Jawa' },
  { kodeUpbjj: '76', namaUpbjj: 'Jember', lat: -8.1845, lng: 113.6681, region: 'Jawa' },
  { kodeUpbjj: '77', namaUpbjj: 'Denpasar', lat: -8.6705, lng: 115.2126, region: 'Bali & Nusa Tenggara' },
  { kodeUpbjj: '78', namaUpbjj: 'Mataram', lat: -8.5833, lng: 116.1167, region: 'Bali & Nusa Tenggara' },
  { kodeUpbjj: '79', namaUpbjj: 'Kupang', lat: -10.1772, lng: 123.607, region: 'Bali & Nusa Tenggara' },
  { kodeUpbjj: '47', namaUpbjj: 'Pontianak', lat: -0.0263, lng: 109.3425, region: 'Kalimantan' },
  { kodeUpbjj: '48', namaUpbjj: 'Palangka Raya', lat: -2.2161, lng: 113.914, region: 'Kalimantan' },
  { kodeUpbjj: '49', namaUpbjj: 'Banjarmasin', lat: -3.3186, lng: 114.5944, region: 'Kalimantan' },
  { kodeUpbjj: '50', namaUpbjj: 'Samarinda', lat: -0.5022, lng: 117.1536, region: 'Kalimantan' },
  { kodeUpbjj: '51', namaUpbjj: 'Tarakan', lat: 3.3274, lng: 117.5785, region: 'Kalimantan' },
  { kodeUpbjj: '80', namaUpbjj: 'Makassar', lat: -5.1477, lng: 119.4327, region: 'Sulawesi' },
  { kodeUpbjj: '81', namaUpbjj: 'Majene', lat: -3.5403, lng: 118.9707, region: 'Sulawesi' },
  { kodeUpbjj: '82', namaUpbjj: 'Palu', lat: -0.8917, lng: 119.8707, region: 'Sulawesi' },
  { kodeUpbjj: '83', namaUpbjj: 'Kendari', lat: -3.9985, lng: 122.5129, region: 'Sulawesi' },
  { kodeUpbjj: '84', namaUpbjj: 'Manado', lat: 1.4748, lng: 124.8421, region: 'Sulawesi' },
  { kodeUpbjj: '85', namaUpbjj: 'Gorontalo', lat: 0.5435, lng: 123.0568, region: 'Sulawesi' },
  { kodeUpbjj: '86', namaUpbjj: 'Ambon', lat: -3.6954, lng: 128.1814, region: 'Maluku & Papua' },
  { kodeUpbjj: '89', namaUpbjj: 'Ternate', lat: 0.7893, lng: 127.387, region: 'Maluku & Papua' },
  { kodeUpbjj: '10', namaUpbjj: 'Sorong', lat: -0.8762, lng: 131.2558, region: 'Maluku & Papua' },
  { kodeUpbjj: '87', namaUpbjj: 'Jayapura', lat: -2.5916, lng: 140.669, region: 'Maluku & Papua' },
  { kodeUpbjj: '90', namaUpbjj: 'Layanan Luar Negeri', lat: 1.3521, lng: 103.8198, region: 'Luar Negeri' },
]

export const UT_DAERAH_BY_CODE = new Map(UT_DAERAH_GEO.map((u) => [u.kodeUpbjj, u]))

/**
 * Normalisasi kode & nama UT Daerah; seluruh entri Luar Negeri / Lain-lain disatukan ke kode '90' (Layanan Luar Negeri).
 */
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

  // Satukan semua entri Luar Negeri / Lain-lain / kode non-domestik ke satu entry '90'
  return UT_DAERAH_BY_CODE.get('90')!
}

/**
 * Poligon garis besar kepulauan Indonesia (lon, lat) untuk ekstrusi peta 3D Three.js.
 */
export const INDONESIA_ISLANDS_POLYGONS: Array<{ name: string; coords: Array<[number, number]> }> = [
  {
    name: 'Sumatera',
    coords: [
      [95.3, 5.6], [97.4, 5.2], [99.6, 3.6], [102.2, 1.9], [104.5, 0.9],
      [105.9, -1.7], [105.8, -5.9], [104.4, -5.9], [102.1, -3.9], [100.3, -0.9],
      [98.6, 1.7], [96.2, 4.1],
    ],
  },
  {
    name: 'Jawa',
    coords: [
      [105.4, -6.1], [107.2, -6.0], [109.6, -6.8], [111.5, -6.7], [114.4, -7.7],
      [114.4, -8.7], [111.8, -8.3], [109.0, -7.8], [106.5, -7.4], [105.2, -6.8],
    ],
  },
  {
    name: 'Kalimantan',
    coords: [
      [109.1, 1.9], [112.0, 1.6], [115.2, 3.8], [117.9, 4.2], [118.9, 1.2],
      [117.6, -1.2], [116.2, -3.9], [113.5, -3.5], [110.2, -3.0], [108.9, -0.5],
    ],
  },
  {
    name: 'Sulawesi',
    coords: [
      [119.3, 1.2], [122.2, 1.1], [125.1, 1.6], [124.4, 0.4], [121.8, 0.4],
      [123.3, -1.6], [122.9, -4.4], [120.5, -5.6], [119.4, -5.4], [119.1, -3.4],
      [118.8, -1.4],
    ],
  },
  {
    name: 'Bali & Nusa Tenggara',
    coords: [
      [114.6, -8.1], [116.6, -8.3], [118.9, -8.4], [123.9, -9.9], [124.8, -9.5],
      [123.5, -10.4], [119.2, -9.7], [116.0, -8.9], [114.5, -8.6],
    ],
  },
  {
    name: 'Maluku',
    coords: [
      [127.3, 1.7], [128.6, 1.4], [128.2, -0.5], [130.6, -3.1], [128.1, -3.8],
      [126.1, -3.6], [127.0, 0.2],
    ],
  },
  {
    name: 'Papua',
    coords: [
      [130.9, -0.8], [134.1, -0.7], [136.4, -1.8], [140.9, -2.6], [141.0, -9.1],
      [138.0, -8.2], [135.2, -4.6], [132.4, -3.2], [130.5, -1.8],
    ],
  },
]


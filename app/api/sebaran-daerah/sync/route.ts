import { NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { getExternalToken } from '@/lib/external-auth'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { UT_DAERAH_BY_CODE, normalizeUtDaerah } from '@/lib/ut-daerah-geo'

export const dynamic = 'force-dynamic'

type AggBucket = {
  fakultasCode: string
  fakultasName: string
  kodeUpbjj: string
  namaUpbjj: string
  prodiCode: string
  prodiName: string
  aktifCount: number
  nonAktifCount: number
  belumRegCount: number
  belumBayarCount: number
  totalCount: number
}

function resolveFakultas(fakultasObj: any, prodiInfo: ReturnType<typeof resolveProdiInfo>) {
  const rawCode = String(
    fakultasObj?.singkatan || fakultasObj?.kode_fakultas || ''
  ).trim().toUpperCase()
  const rawName = String(fakultasObj?.nama_fakultas || '').trim()

  if (prodiInfo || rawCode === '3' || rawCode === 'FHISIP') {
    return {
      fakultasCode: 'FHISIP',
      fakultasName: rawName || 'Fakultas Hukum, Ilmu Sosial dan Ilmu Politik',
    }
  }
  if (rawCode === '1' || rawCode === 'FE' || rawCode === 'FEB') {
    return {
      fakultasCode: rawCode === '1' ? 'FEB' : rawCode,
      fakultasName: rawName || 'Fakultas Ekonomi dan Bisnis',
    }
  }
  if (rawCode === '2' || rawCode === 'FKIP') {
    return {
      fakultasCode: 'FKIP',
      fakultasName: rawName || 'Fakultas Keguruan dan Ilmu Pendidikan',
    }
  }
  if (rawCode === '4' || rawCode === 'FST') {
    return {
      fakultasCode: 'FST',
      fakultasName: rawName || 'Fakultas Sains dan Teknologi',
    }
  }
  if (rawCode === '5' || rawCode === 'PPS' || rawCode === 'SPS') {
    return {
      fakultasCode: 'SPs',
      fakultasName: rawName || 'Sekolah Pascasarjana',
    }
  }

  return {
    fakultasCode: rawCode || 'UT',
    fakultasName: rawName || 'Universitas Terbuka',
  }
}

async function flushBucketsToDb(masa: string, buckets: Map<string, AggBucket>, now: Date) {
  const rows = Array.from(buckets.values())
  if (rows.length === 0) return

  // Batch upsert ringkas ke tabel sebaran_ut_daerah (hanya ~400-1500 baris agregasi)
  const chunkSize = 400
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    const values: any[] = []
    const placeholders = chunk.map((r, idx) => {
      const base = idx * 14
      values.push(
        crypto.randomUUID(),
        masa,
        r.fakultasCode,
        r.fakultasName,
        r.kodeUpbjj,
        r.namaUpbjj,
        r.prodiCode,
        r.prodiName,
        r.aktifCount,
        r.nonAktifCount,
        r.belumRegCount,
        r.belumBayarCount,
        r.totalCount,
        now
      )
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}::int, $${base + 10}::int, $${base + 11}::int, $${base + 12}::int, $${base + 13}::int, $${base + 14}::timestamp, $${base + 14}::timestamp)`
    })

    const sql = `
      INSERT INTO "sebaran_ut_daerah" (
        "id", "masa", "fakultasCode", "fakultasName", "kodeUpbjj", "namaUpbjj",
        "prodiCode", "prodiName", "aktifCount", "nonAktifCount", "belumRegCount",
        "belumBayarCount", "totalCount", "syncedAt", "updatedAt"
      )
      VALUES ${placeholders.join(', ')}
      ON CONFLICT ("masa", "kodeUpbjj", "prodiCode")
      DO UPDATE SET
        "fakultasCode" = CASE WHEN EXCLUDED."fakultasCode" <> 'UT' THEN EXCLUDED."fakultasCode" ELSE "sebaran_ut_daerah"."fakultasCode" END,
        "fakultasName" = CASE WHEN EXCLUDED."fakultasName" <> 'Universitas Terbuka' THEN EXCLUDED."fakultasName" ELSE "sebaran_ut_daerah"."fakultasName" END,
        "namaUpbjj" = EXCLUDED."namaUpbjj",
        "prodiName" = EXCLUDED."prodiName",
        "aktifCount" = "sebaran_ut_daerah"."aktifCount" + EXCLUDED."aktifCount",
        "nonAktifCount" = "sebaran_ut_daerah"."nonAktifCount" + EXCLUDED."nonAktifCount",
        "belumRegCount" = "sebaran_ut_daerah"."belumRegCount" + EXCLUDED."belumRegCount",
        "belumBayarCount" = "sebaran_ut_daerah"."belumBayarCount" + EXCLUDED."belumBayarCount",
        "totalCount" = "sebaran_ut_daerah"."totalCount" + EXCLUDED."totalCount",
        "syncedAt" = EXCLUDED."syncedAt",
        "updatedAt" = EXCLUDED."updatedAt"
    `
    await prisma.$executeRawUnsafe(sql, ...values)
  }
}

export async function POST(req: NextRequest) {
  const token = cookies().get(ACCESS_COOKIE)?.value
  let isSuperAdmin = false
  if (token) {
    const session = await verifyAccessToken(token)
    if (session && session.role === 'superadmin') isSuperAdmin = true
  }
  if (!isSuperAdmin) {
    return new Response(
      JSON.stringify({ error: 'Forbidden: hanya pengelola utama yang dapat memperbarui data.' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    )
  }

  const body = await req.json().catch(() => ({}))
  const masa = String(body.masa || '20261').trim()
  const requestedPages = Number(body.pages)
  const isFullSync = !requestedPages || requestedPages <= 0
  const maxPages = isFullSync ? 1000 : Math.min(Math.max(1, requestedPages), 1000)
  const limitPerPage = 5000

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: any) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
      }

      try {
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

        send({
          type: 'progress',
          percentage: 2,
          statusText: 'Menghubungkan ke layanan data akademik UT...',
        })

        const [vaConfig, hsConfig, billConfig] = await Promise.all([
          prisma.apiConfig.findUnique({ where: { code: 'VA_BVU_DHIM_Y' } }),
          prisma.apiConfig.findUnique({ where: { code: 'H_HSRE6NTWU' } }),
          prisma.apiConfig.findUnique({ where: { code: 'F_TG_FH3J_R6E' } }),
        ])

        const dpConfig =
          (hsConfig && hsConfig.status !== 'INACTIVE' ? hsConfig : null) ||
          (vaConfig && vaConfig.status !== 'INACTIVE' ? vaConfig : null) ||
          hsConfig ||
          vaConfig

        const providerId = dpConfig?.providerId || 'cms2xftc200005b3u3qzeqr8l'
        const tokenRes = await getExternalToken(providerId)

        if (!tokenRes.success || !tokenRes.token) {
          send({
            type: 'error',
            error: `Gagal otentikasi layanan UT: ${tokenRes.error || 'Token tidak valid'}`,
          })
          controller.close()
          return
        }

        const authHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          [tokenRes.headerName]: `${tokenRes.headerPrefix}${tokenRes.token}`,
        }

        // Siapkan token terpisah untuk Phase 2 (Billing) jika menggunakan penyedia API berbeda
        let billAuthHeaders: Record<string, string> = authHeaders
        if (billConfig?.providerId && billConfig.providerId !== providerId) {
          const billTokenRes = await getExternalToken(billConfig.providerId)
          if (billTokenRes.success && billTokenRes.token) {
            billAuthHeaders = {
              'Content-Type': 'application/json',
              [billTokenRes.headerName]: `${billTokenRes.headerPrefix}${billTokenRes.token}`,
            }
          }
        }

        const getOrCreateBucket = (
          map: Map<string, AggBucket>,
          fakultasCode: string,
          fakultasName: string,
          kodeUpbjj: string,
          namaUpbjj: string,
          prodiCode: string,
          prodiName: string
        ): AggBucket => {
          const key = `${kodeUpbjj}|${prodiCode}`
          let b = map.get(key)
          if (!b) {
            const geo = UT_DAERAH_BY_CODE.get(kodeUpbjj)
            b = {
              fakultasCode,
              fakultasName,
              kodeUpbjj,
              namaUpbjj: geo?.namaUpbjj || namaUpbjj || `UT Daerah ${kodeUpbjj}`,
              prodiCode,
              prodiName,
              aktifCount: 0,
              nonAktifCount: 0,
              belumRegCount: 0,
              belumBayarCount: 0,
              totalCount: 0,
            }
            map.set(key, b)
          }
          return b
        }

        type PageFetchResult = { items: any[]; totalPages: number | null }
        const concurrency = 5
        const dpBaseUrl =
          dpConfig?.targetUrl || 'https://api-srs.ut.ac.id/api-srs-mahasiswa/v1/data-pribadi'
        let detectedTotalPages: number | null = null
        let totalProcessed = 0

        // Phase 1: Tarik Data Pribadi seluruh fakultas & rangkum langsung di memori (~1.500 baris agregasi, < 1 MB)
        const aggBuckets = new Map<string, AggBucket>()

        for (let start = 1; start <= maxPages; start += concurrency) {
          const effectiveMax: number = detectedTotalPages
            ? Math.min(maxPages, detectedTotalPages)
            : maxPages
          if (start > effectiveMax) break

          const pages: number[] = Array.from(
            { length: Math.min(concurrency, effectiveMax - start + 1) },
            (_, i) => start + i
          )
          const denom: number = detectedTotalPages || (isFullSync ? 300 : maxPages)
          const pct = Math.min(58, Math.max(3, Math.round((start / denom) * 58)))

          send({
            type: 'progress',
            percentage: pct,
            statusText: detectedTotalPages
              ? `Mengambil data mahasiswa seluruh fakultas (hal. ${pages[0]}–${pages[pages.length - 1]} dari ${detectedTotalPages})...`
              : `Mengambil data mahasiswa seluruh fakultas (hal. ${pages[0]}–${pages[pages.length - 1]})...`,
          })

          const results: PageFetchResult[] = await Promise.all(
            pages.map(async (pIdx: number): Promise<PageFetchResult> => {
              try {
                if (dpConfig?.graphqlQuery) {
                  const queryStr = dpConfig.graphqlQuery.split(/variables\s*:\s*(?:\|-)?/)[0].trim()
                  const vars: Record<string, any> = {}
                  if (queryStr.includes('$skip')) vars.skip = (pIdx - 1) * limitPerPage
                  if (queryStr.includes('$limit')) vars.limit = limitPerPage
                  if (queryStr.includes('$take')) vars.take = limitPerPage
                  if (queryStr.includes('$page')) vars.page = pIdx
                  if (queryStr.includes('$sort')) vars.sort = 'ASC'
                  if (queryStr.includes('$search')) vars.search = ''

                  const res = await fetch(dpBaseUrl, {
                    method: 'POST',
                    headers: authHeaders,
                    body: JSON.stringify({ query: queryStr, variables: vars }),
                  })
                  if (!res.ok) return { items: [], totalPages: null }
                  const json = await res.json()
                  const dataObj = json?.data || {}
                  let items: any[] = []
                  let totalPagesVal: number | null = null
                  for (const val of Object.values(dataObj) as any[]) {
                    if (Array.isArray(val)) {
                      items = val
                      break
                    }
                    if (val && typeof val === 'object') {
                      const arr = val.items || val.data || val.rows || val.dataPribadi
                      if (Array.isArray(arr)) {
                        items = arr
                        const totalItems = Number(val.total || val.totalCount || val.meta?.total || 0)
                        const tp = Number(val.totalPages || val.meta?.totalPages || 0)
                        if (tp > 0) totalPagesVal = tp
                        else if (totalItems > 0) totalPagesVal = Math.ceil(totalItems / limitPerPage)
                        break
                      }
                    }
                  }
                  return { items, totalPages: totalPagesVal }
                }

                const u = new URL(dpBaseUrl)
                u.searchParams.set('limit', String(limitPerPage))
                u.searchParams.set('page', String(pIdx))
                const res = await fetch(u.toString(), { headers: billAuthHeaders })
                if (!res.ok) return { items: [], totalPages: null }
                const json = await res.json()
                const totalPagesVal =
                  Number(
                    json.data?.meta?.totalPages ||
                      json.data?.totalPages ||
                      json.meta?.totalPages ||
                      json.total_pages ||
                      0
                  ) || null
                return {
                  items: json.data?.dataPribadi || json.data?.items || [],
                  totalPages: totalPagesVal,
                }
              } catch {
                return { items: [], totalPages: null }
              }
            })
          )

          for (const r of results) {
            if (r.totalPages && (!detectedTotalPages || r.totalPages > detectedTotalPages)) {
              detectedTotalPages = r.totalPages
            }
          }

          const flat: any[] = results.flatMap((r: PageFetchResult) => r.items)
          if (flat.length === 0) break

          for (const item of flat) {
            const prodiObj = item.info_ut?.program_studi || item.programStudi || item.program_studi
            const rawProdiCode = String(
              prodiObj?.kode_program_studi || prodiObj?.kodeProgramStudi || ''
            ).trim()
            const rawProdiName = String(
              prodiObj?.nama_program_studi || prodiObj?.namaProgramStudi || ''
            ).trim()
            const rawFakultasInput =
              prodiObj?.fakultas ||
              prodiObj?.fakultasData?.namaFakultas ||
              prodiObj?.fakultasData?.kodeFakultas ||
              prodiObj?.fakultasData
            const prodiInfo = resolveProdiInfo(rawProdiCode || rawProdiName)
            const { fakultasCode, fakultasName } = resolveFakultas(
              rawFakultasInput,
              prodiInfo
            )

            const prodiCode = (
              prodiInfo?.officialCode ||
              rawProdiCode ||
              rawProdiName ||
              'LAINNYA'
            )
              .slice(0, 20)
              .toUpperCase()
            const prodiName = prodiInfo?.name || rawProdiName || `Program Studi ${prodiCode}`

            const upbjjObj = item.info_ut?.upbjj || item.upbjj || item.upbjjData
            const normGeo = normalizeUtDaerah(
              String(upbjjObj?.kode_upbjj || upbjjObj?.kodeUpbjj || item.kodeUpbjj || '90'),
              String(upbjjObj?.nama_upbjj || upbjjObj?.namaUpbjj || item.namaUpbjj || 'Layanan Luar Negeri')
            )
            const kodeUpbjj = normGeo.kodeUpbjj
            const namaUpbjj = normGeo.namaUpbjj

            const statusStr = String(
              item.status_data_pribadi?.keterangan ||
                item.statusDataPribadi?.keterangan ||
                item.statusMahasiswa?.keterangan ||
                item.status?.keterangan ||
                ''
            )
              .trim()
              .toLowerCase()
            const b = getOrCreateBucket(
              aggBuckets,
              fakultasCode,
              fakultasName,
              kodeUpbjj,
              namaUpbjj,
              prodiCode,
              prodiName
            )
            b.totalCount += 1
            if (statusStr === 'aktif') {
              b.aktifCount += 1
            } else if (statusStr === 'non-aktif') {
              b.nonAktifCount += 1
            } else if (statusStr.includes('belum pernah registrasi')) {
              b.belumRegCount += 1
            }
          }

          totalProcessed += flat.length

          if (flat.length < pages.length * limitPerPage) {
            break
          }
        }

        // Phase 2: Tarik Data Billing Masa & rangkum tagihan Belum Bayar Registrasi
        const billBaseUrl =
          billConfig?.targetUrl || 'https://api-srs.ut.ac.id/api-srs-mahasiswa/v1/data-billing'
        const maxBillPages = isFullSync ? 500 : Math.min(maxPages, 200)
        const seenUnpaidNims = new Set<string>()
        let detectedBillPages: number | null = null

        for (let start = 1; start <= maxBillPages; start += concurrency) {
          const effectiveBillMax: number = detectedBillPages
            ? Math.min(maxBillPages, detectedBillPages)
            : maxBillPages
          if (start > effectiveBillMax) break

          const pages: number[] = Array.from(
            { length: Math.min(concurrency, effectiveBillMax - start + 1) },
            (_, i) => start + i
          )
          const denom: number = detectedBillPages || 60
          const pct = 58 + Math.min(34, Math.round((start / denom) * 34))

          send({
            type: 'progress',
            percentage: pct,
            statusText: `Memeriksa tagihan registrasi masa ${masa} (hal. ${pages[0]}–${pages[pages.length - 1]})...`,
          })

          const results: PageFetchResult[] = await Promise.all(
            pages.map(async (pIdx: number): Promise<PageFetchResult> => {
              try {
                const u = new URL(billBaseUrl)
                u.searchParams.set('masa', masa)
                u.searchParams.set('limit', String(limitPerPage))
                u.searchParams.set('page', String(pIdx))
                const res = await fetch(u.toString(), { headers: billAuthHeaders })
                if (!res.ok) return { items: [], totalPages: null }
                const json = await res.json()
                const totalPagesVal =
                  Number(
                    json.data?.meta?.totalPages ||
                      json.data?.totalPages ||
                      json.meta?.totalPages ||
                      json.total_pages ||
                      0
                  ) || null
                return {
                  items: json.data?.dataBilling || json.data?.items || [],
                  totalPages: totalPagesVal,
                }
              } catch {
                return { items: [], totalPages: null }
              }
            })
          )

          for (const r of results) {
            if (r.totalPages && (!detectedBillPages || r.totalPages > detectedBillPages)) {
              detectedBillPages = r.totalPages
            }
          }

          const flat: any[] = results.flatMap((r: PageFetchResult) => r.items)
          if (flat.length === 0) break

          for (const bill of flat) {
            const kodeStatusBayar = String(bill.status_pembayaran?.kode_status_terbayar ?? '')
            const kodeStatusBilling = String(
              bill.status_billing?.kode_status_billing ?? ''
            ).toLowerCase()
            if (kodeStatusBayar !== '0' || kodeStatusBilling === 'x') continue

            const nim = String(bill.nim || '').trim()
            if (!nim || seenUnpaidNims.has(nim)) continue
            seenUnpaidNims.add(nim)

            const rawBillUpbjj = bill.billing_info?.[0]?.wilayah_ujian?.upbjj
            const rawBillProdi = bill.billing_info?.[0]?.program_studi || bill.program_studi

            const normGeo = normalizeUtDaerah(
              String(rawBillUpbjj?.kode_upbjj || '90'),
              String(rawBillUpbjj?.nama_upbjj || 'Layanan Luar Negeri')
            )
            const kodeUpbjj = normGeo.kodeUpbjj
            const namaUpbjj = normGeo.namaUpbjj

            const rawCode = String(rawBillProdi?.kode_program_studi || '').trim()
            const rawName = String(rawBillProdi?.nama_program_studi || '').trim()
            const pInfo = resolveProdiInfo(rawCode || rawName)
            const fk = resolveFakultas(rawBillProdi?.fakultas, pInfo)
            const prodiCode = (pInfo?.officialCode || rawCode || 'LAINNYA')
              .slice(0, 20)
              .toUpperCase()
            const prodiName = pInfo?.name || rawName || 'Program Studi Lainnya'

            const b = getOrCreateBucket(
              aggBuckets,
              fk.fakultasCode,
              fk.fakultasName,
              kodeUpbjj,
              namaUpbjj,
              prodiCode,
              prodiName
            )
            b.belumBayarCount += 1
          }

          if (flat.length < pages.length * limitPerPage) {
            break
          }
        }

        if (aggBuckets.size === 0 || totalProcessed === 0) {
          send({
            type: 'error',
            error: 'Tidak ada data mahasiswa yang berhasil ditarik dari layanan UT. Data sebelumnya tetap dipertahankan.',
          })
          controller.close()
          return
        }

        send({
          type: 'progress',
          percentage: 95,
          statusText: 'Menyimpan rekapitulasi sebaran UT Daerah...',
        })

        // Simpan satu kali di akhir hanya jika penarikan data berhasil (agar data lama tidak hilang jika gagal)
        await prisma.$executeRawUnsafe(`DELETE FROM "sebaran_ut_daerah" WHERE "masa" = $1`, masa)
        await flushBucketsToDb(masa, aggBuckets, new Date())
        aggBuckets.clear()

        send({
          type: 'complete',
          percentage: 100,
          message: `Pembaruan peta sebaran masa ${masa} selesai (${totalProcessed.toLocaleString('id-ID')} data mahasiswa telah dirangkum).`,
        })
      } catch (err: any) {
        send({
          type: 'error',
          error: err?.message || 'Terjadi gangguan saat memperbarui data sebaran UT Daerah.',
        })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}

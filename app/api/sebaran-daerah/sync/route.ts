import { NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { getExternalToken } from '@/lib/external-auth'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { UT_DAERAH_BY_CODE } from '@/lib/ut-daerah-geo'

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
  // pages === 0 berarti penarikan penuh seluruh halaman mahasiswa UT hingga habis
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

        const [dpConfig, billConfig] = await Promise.all([
          prisma.apiConfig.findUnique({ where: { code: 'H_HSRE6NTWU' } }),
          prisma.apiConfig.findUnique({ where: { code: 'F_TG_FH3J_R6E' } }),
        ])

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

        const buckets = new Map<string, AggBucket>()
        const nimLookup = new Map<
          string,
          {
            fakultasCode: string
            fakultasName: string
            kodeUpbjj: string
            namaUpbjj: string
            prodiCode: string
            prodiName: string
          }
        >()

        const getOrCreateBucket = (
          fakultasCode: string,
          fakultasName: string,
          kodeUpbjj: string,
          namaUpbjj: string,
          prodiCode: string,
          prodiName: string
        ): AggBucket => {
          const key = `${kodeUpbjj}|${prodiCode}`
          let b = buckets.get(key)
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
            buckets.set(key, b)
          }
          return b
        }

        // Phase 1: Tarik Data Pribadi Seluruh Fakultas UT (Aktif, Non-Aktif, Belum Reg, Prodi, UT Daerah)
        type PageFetchResult = { items: any[]; totalPages: number | null }
        const concurrency = 5
        const dpBaseUrl =
          dpConfig?.targetUrl || 'https://api-srs.ut.ac.id/api-srs-mahasiswa/v1/data-pribadi'
        let detectedTotalPages: number | null = null

        for (let start = 1; start <= maxPages; start += concurrency) {
          const effectiveMax: number = detectedTotalPages ? Math.min(maxPages, detectedTotalPages) : maxPages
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
                const u = new URL(dpBaseUrl)
                u.searchParams.set('limit', String(limitPerPage))
                u.searchParams.set('page', String(pIdx))
                const res = await fetch(u.toString(), { headers: authHeaders })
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
            const rawProdiCode = String(
              item.info_ut?.program_studi?.kode_program_studi || ''
            ).trim()
            const rawProdiName = String(
              item.info_ut?.program_studi?.nama_program_studi || ''
            ).trim()
            const prodiInfo = resolveProdiInfo(rawProdiCode || rawProdiName)
            const { fakultasCode, fakultasName } = resolveFakultas(
              item.info_ut?.program_studi?.fakultas,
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

            const kodeUpbjj = String(item.info_ut?.upbjj?.kode_upbjj || '00')
              .trim()
              .padStart(2, '0')
            const namaUpbjj = String(item.info_ut?.upbjj?.nama_upbjj || 'Lain lain').trim()
            const nim = String(item.nim || '').trim()
            if (nim) {
              nimLookup.set(nim, {
                fakultasCode,
                fakultasName,
                kodeUpbjj,
                namaUpbjj,
                prodiCode,
                prodiName,
              })
            }

            const statusStr = String(item.status_data_pribadi?.keterangan || '')
              .trim()
              .toLowerCase()
            const b = getOrCreateBucket(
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

          // Jika jumlah item yang kembali lebih sedikit dari kapasitas batch penuh, berarti sudah mencapai halaman terakhir
          if (flat.length < pages.length * limitPerPage) {
            break
          }
        }

        // Phase 2: Tarik Data Billing Masa (Status Belum Bayar Registrasi Seluruh Fakultas)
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
            statusText: `Memeriksa tagihan registrasi belum terbayar masa ${masa} (hal. ${pages[0]}–${pages[pages.length - 1]})...`,
          })

          const results: PageFetchResult[] = await Promise.all(
            pages.map(async (pIdx: number): Promise<PageFetchResult> => {
              try {
                const u = new URL(billBaseUrl)
                u.searchParams.set('masa', masa)
                u.searchParams.set('limit', String(limitPerPage))
                u.searchParams.set('page', String(pIdx))
                const res = await fetch(u.toString(), { headers: authHeaders })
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

            const studentMeta = nimLookup.get(nim)
            const rawBillUpbjj = bill.billing_info?.[0]?.wilayah_ujian?.upbjj
            const rawBillProdi = bill.billing_info?.[0]?.program_studi || bill.program_studi

            const kodeUpbjj = String(
              studentMeta?.kodeUpbjj || rawBillUpbjj?.kode_upbjj || '00'
            )
              .trim()
              .padStart(2, '0')
            const namaUpbjj = String(
              studentMeta?.namaUpbjj || rawBillUpbjj?.nama_upbjj || 'Lain lain'
            ).trim()

            let fakultasCode = studentMeta?.fakultasCode || 'UT'
            let fakultasName = studentMeta?.fakultasName || 'Universitas Terbuka'
            let prodiCode = studentMeta?.prodiCode || ''
            let prodiName = studentMeta?.prodiName || ''

            if (!studentMeta) {
              const rawCode = String(rawBillProdi?.kode_program_studi || '').trim()
              const rawName = String(rawBillProdi?.nama_program_studi || '').trim()
              const pInfo = resolveProdiInfo(rawCode || rawName)
              const fk = resolveFakultas(rawBillProdi?.fakultas, pInfo)
              fakultasCode = fk.fakultasCode
              fakultasName = fk.fakultasName
              prodiCode = (pInfo?.officialCode || rawCode || 'LAINNYA').slice(0, 20).toUpperCase()
              prodiName = pInfo?.name || rawName || 'Program Studi Lainnya'
            }

            seenUnpaidNims.add(nim)
            const b = getOrCreateBucket(
              fakultasCode,
              fakultasName,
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

        send({
          type: 'progress',
          percentage: 95,
          statusText: 'Menyimpan rekap sebaran seluruh fakultas per UT Daerah...',
        })

        const now = new Date()
        const finalRows = Array.from(buckets.values())

        await prisma.$transaction([
          prisma.sebaranUtDaerah.deleteMany({ where: { masa } }),
          ...(finalRows.length > 0
            ? [
                prisma.sebaranUtDaerah.createMany({
                  data: finalRows.map((r) => ({
                    masa,
                    fakultasCode: r.fakultasCode,
                    fakultasName: r.fakultasName,
                    kodeUpbjj: r.kodeUpbjj,
                    namaUpbjj: r.namaUpbjj,
                    prodiCode: r.prodiCode,
                    prodiName: r.prodiName,
                    aktifCount: r.aktifCount,
                    nonAktifCount: r.nonAktifCount,
                    belumRegCount: r.belumRegCount,
                    belumBayarCount: r.belumBayarCount,
                    totalCount: r.totalCount,
                    syncedAt: now,
                  })),
                }),
              ]
            : []),
        ])

        send({
          type: 'complete',
          percentage: 100,
          message: `Pembaruan peta sebaran seluruh fakultas masa ${masa} selesai (${finalRows.length} kelompok UT Daerah & Prodi).`,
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

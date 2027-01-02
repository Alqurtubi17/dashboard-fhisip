import { NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { getExternalToken } from '@/lib/external-auth'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { UT_DAERAH_BY_CODE } from '@/lib/ut-daerah-geo'

export const dynamic = 'force-dynamic'

type AggBucket = {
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

export async function POST(req: NextRequest) {
  const token = cookies().get(ACCESS_COOKIE)?.value
  let isSuperAdmin = false
  if (token) {
    const session = await verifyAccessToken(token)
    if (session && session.role === 'superadmin') isSuperAdmin = true
  }
  if (!isSuperAdmin) {
    return new Response(JSON.stringify({ error: 'Forbidden: hanya pengelola utama yang dapat memperbarui data.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const body = await req.json().catch(() => ({}))
  const masa = String(body.masa || '20261').trim()
  const maxPages = Math.min(Math.max(1, Number(body.pages) || 10), 250)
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
        const nimLookup = new Map<string, { kodeUpbjj: string; namaUpbjj: string; prodiCode: string; prodiName: string }>()

        const getOrCreateBucket = (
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

        // Phase 1: Tarik Data Pribadi (Status Aktif, Non-Aktif, Belum Reg, Prodi, UT Daerah)
        const concurrency = 4
        const dpBaseUrl = dpConfig?.targetUrl || 'https://api-srs.ut.ac.id/api-srs-mahasiswa/v1/data-pribadi'

        for (let start = 1; start <= maxPages; start += concurrency) {
          const pages = Array.from(
            { length: Math.min(concurrency, maxPages - start + 1) },
            (_, i) => start + i
          )
          const pct = Math.min(55, Math.round((start / maxPages) * 55))

          send({
            type: 'progress',
            percentage: pct,
            statusText: `Mengambil data status mahasiswa (halaman ${pages[0]}–${pages[pages.length - 1]})...`,
          })

          const results = await Promise.all(
            pages.map(async (pIdx) => {
              try {
                const u = new URL(dpBaseUrl)
                u.searchParams.set('limit', String(limitPerPage))
                u.searchParams.set('page', String(pIdx))
                const res = await fetch(u.toString(), { headers: authHeaders })
                if (!res.ok) return []
                const json = await res.json()
                return json.data?.dataPribadi || json.data?.items || []
              } catch {
                return []
              }
            })
          )

          const flat = results.flat()
          if (flat.length === 0) break

          for (const item of flat) {
            const rawProdi =
              item.info_ut?.program_studi?.kode_program_studi ||
              item.info_ut?.program_studi?.nama_program_studi ||
              ''
            const prodiInfo = resolveProdiInfo(rawProdi)
            const fkCode = String(item.info_ut?.program_studi?.fakultas?.kode_fakultas || '').trim()
            if (!prodiInfo && fkCode !== '3') continue // Fokus FHISIP UT

            const prodiCode = prodiInfo?.officialCode || String(rawProdi || 'FHISIP').slice(0, 12)
            const prodiName =
              prodiInfo?.name ||
              String(item.info_ut?.program_studi?.nama_program_studi || 'FHISIP UT').trim()

            const kodeUpbjj = String(item.info_ut?.upbjj?.kode_upbjj || '00').trim().padStart(2, '0')
            const namaUpbjj = String(item.info_ut?.upbjj?.nama_upbjj || 'Lain lain').trim()
            const nim = String(item.nim || '').trim()
            if (nim) {
              nimLookup.set(nim, { kodeUpbjj, namaUpbjj, prodiCode, prodiName })
            }

            const statusStr = String(item.status_data_pribadi?.keterangan || '').trim().toLowerCase()
            const b = getOrCreateBucket(kodeUpbjj, namaUpbjj, prodiCode, prodiName)
            b.totalCount += 1
            if (statusStr === 'aktif') {
              b.aktifCount += 1
            } else if (statusStr === 'non-aktif') {
              b.nonAktifCount += 1
            } else if (statusStr.includes('belum pernah registrasi')) {
              b.belumRegCount += 1
            }
          }
        }

        // Phase 2: Tarik Data Billing Masa (Status Belum Bayar Registrasi)
        const billBaseUrl = billConfig?.targetUrl || 'https://api-srs.ut.ac.id/api-srs-mahasiswa/v1/data-billing'
        const billPages = Math.min(maxPages, 40)
        const seenUnpaidNims = new Set<string>()

        for (let start = 1; start <= billPages; start += concurrency) {
          const pages = Array.from(
            { length: Math.min(concurrency, billPages - start + 1) },
            (_, i) => start + i
          )
          const pct = 55 + Math.min(35, Math.round((start / billPages) * 35))

          send({
            type: 'progress',
            percentage: pct,
            statusText: `Memeriksa data tagihan registrasi masa ${masa} (halaman ${pages[0]}–${pages[pages.length - 1]})...`,
          })

          const results = await Promise.all(
            pages.map(async (pIdx) => {
              try {
                const u = new URL(billBaseUrl)
                u.searchParams.set('masa', masa)
                u.searchParams.set('limit', String(limitPerPage))
                u.searchParams.set('page', String(pIdx))
                const res = await fetch(u.toString(), { headers: authHeaders })
                if (!res.ok) return []
                const json = await res.json()
                return json.data?.dataBilling || json.data?.items || []
              } catch {
                return []
              }
            })
          )

          const flat = results.flat()
          if (flat.length === 0) break

          for (const bill of flat) {
            const kodeStatusBayar = String(bill.status_pembayaran?.kode_status_terbayar ?? '')
            const kodeStatusBilling = String(bill.status_billing?.kode_status_billing ?? '').toLowerCase()
            // Hanya hitung tagihan aktif yang belum dibayar (kode_status_terbayar === '0' dan tidak batal 'x')
            if (kodeStatusBayar !== '0' || kodeStatusBilling === 'x') continue

            const nim = String(bill.nim || '').trim()
            if (!nim || seenUnpaidNims.has(nim)) continue

            const studentMeta = nimLookup.get(nim)
            const rawBillUpbjj = bill.billing_info?.[0]?.wilayah_ujian?.upbjj
            const kodeUpbjj = String(
              studentMeta?.kodeUpbjj || rawBillUpbjj?.kode_upbjj || ''
            )
              .trim()
              .padStart(2, '0')
            if (!kodeUpbjj || kodeUpbjj === '00') continue

            // Jika mahasiswa ditemukan di FHISIP (atau belum ada di lookup, abaikan non-FHISIP)
            if (!studentMeta) continue

            seenUnpaidNims.add(nim)
            const b = getOrCreateBucket(
              kodeUpbjj,
              studentMeta.namaUpbjj,
              studentMeta.prodiCode,
              studentMeta.prodiName
            )
            b.belumBayarCount += 1
          }
        }

        send({
          type: 'progress',
          percentage: 94,
          statusText: 'Menyimpan rekap sebaran per UT Daerah dan Program Studi...',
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
          message: `Pembaruan peta sebaran masa ${masa} selesai (${finalRows.length} kelompok UT Daerah & Prodi).`,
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

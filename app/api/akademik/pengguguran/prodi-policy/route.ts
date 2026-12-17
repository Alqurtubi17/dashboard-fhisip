import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'
import { OFFICIAL_PRODI_LIST } from '@/lib/prodi-codes'

export const dynamic = 'force-dynamic'

async function getCurrentUser(req: Request) {
  let userId = req.headers.get('x-user-id')
  if (!userId) {
    try {
      const cookieStore = cookies()
      const token = cookieStore.get(ACCESS_COOKIE)?.value
      if (token) {
        const session = await verifyAccessToken(token)
        if (session) userId = session.sub
      }
    } catch {
      userId = null
    }
  }
  if (!userId) return null
  return prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  })
}

export async function ensureProdiPolicies() {
  const existing = await prisma.prodiPolicy.findMany()
  const existingMap = new Map(existing.map((p) => [p.prodiCode, p]))

  const missing = OFFICIAL_PRODI_LIST.filter((p) => !existingMap.has(p.officialCode))
  if (missing.length > 0) {
    await prisma.prodiPolicy.createMany({
      data: missing.map((p) => ({
        prodiCode: p.officialCode,
        prodiName: p.name,
        minSks: 144,
        minIpk: 3.0,
        maxSemIpk: 7,
      })),
      skipDuplicates: true,
    })
  }

  return prisma.prodiPolicy.findMany({
    orderBy: { prodiCode: 'asc' },
  })
}

export async function GET() {
  try {
    const policies = await ensureProdiPolicies()
    return NextResponse.json({
      success: true,
      data: policies,
    })
  } catch (error) {
    console.error('Error fetching prodi policies:', error)
    return NextResponse.json({ error: 'Gagal memuat ketentuan SKS dan IPK per prodi' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)
    if (!user || !['superadmin', 'akademik', 'kaprodi'].includes(user.role.slug)) {
      return NextResponse.json(
        { error: 'Forbidden: Anda tidak berwenang mengubah ketentuan SKS dan IPK program studi.' },
        { status: 403 }
      )
    }

    const body = await req.json().catch(() => null)
    if (!body || !body.prodiCode) {
      return NextResponse.json({ error: 'Kode Program Studi wajib disertakan' }, { status: 400 })
    }

    const prodiCode = String(body.prodiCode).trim().toUpperCase()
    if (user.role.slug === 'kaprodi' && user.prodiCode && user.prodiCode !== prodiCode) {
      return NextResponse.json(
        { error: `Anda hanya dapat mengubah ketentuan untuk Prodi ${user.prodiCode}.` },
        { status: 403 }
      )
    }

    await ensureProdiPolicies()

    const minSks = body.minSks !== undefined ? Math.max(1, parseInt(String(body.minSks), 10) || 144) : undefined
    const minIpk = body.minIpk !== undefined ? Math.min(4.0, Math.max(0, parseFloat(String(body.minIpk)) || 3.0)) : undefined
    const maxSemIpk = body.maxSemIpk !== undefined ? Math.max(1, parseInt(String(body.maxSemIpk), 10) || 7) : undefined

    const updateData: Record<string, any> = {}
    if (minSks !== undefined) updateData.minSks = minSks
    if (minIpk !== undefined) updateData.minIpk = Number(minIpk.toFixed(2))
    if (maxSemIpk !== undefined) updateData.maxSemIpk = maxSemIpk

    const updated = await prisma.prodiPolicy.update({
      where: { prodiCode },
      data: updateData,
    })

    await createAuditLog(
      `Update Ketentuan Prodi ${updated.prodiCode}: Min SKS=${updated.minSks}, Batas IPK=${updated.minIpk}, Max Semester=${updated.maxSemIpk}`,
      req
    )

    return NextResponse.json({
      success: true,
      message: `Ketentuan SKS & IPK untuk ${updated.prodiName} berhasil diperbarui.`,
      data: updated,
    })
  } catch (error: any) {
    console.error('Error updating prodi policy:', error)
    return NextResponse.json({ error: error?.message || 'Gagal memperbarui ketentuan prodi' }, { status: 500 })
  }
}

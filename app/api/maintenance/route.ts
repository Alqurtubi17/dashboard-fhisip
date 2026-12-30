import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken, ACCESS_COOKIE } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'
import { getMaintenanceState, saveMaintenanceState } from '@/lib/maintenance'

export const dynamic = 'force-dynamic'

export async function GET() {
  const state = getMaintenanceState()
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

export async function POST(req: NextRequest) {
  try {
    let userId = req.headers.get('x-user-id')
    if (!userId) {
      const cookieStore = cookies()
      const token = cookieStore.get(ACCESS_COOKIE)?.value
      if (token) {
        const session = await verifyAccessToken(token)
        if (session) userId = session.sub
      }
    }

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    })

    if (!user || user.role.slug !== 'superadmin') {
      return NextResponse.json(
        { error: 'Hanya Super Admin yang berhak mengubah mode pemeliharaan sistem.' },
        { status: 403 }
      )
    }

    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 })
    }

    const nextState = saveMaintenanceState({
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
      title: body.title !== undefined ? String(body.title) : undefined,
      message: body.message !== undefined ? String(body.message) : undefined,
      estimatedDone: body.estimatedDone !== undefined ? String(body.estimatedDone) : undefined,
      updatedBy: user.name,
    })

    await createAuditLog(
      `MAINTENANCE_MODE: ${nextState.enabled ? 'AKTIF' : 'NONAKTIF'} oleh ${user.name}`,
      req
    )

    return NextResponse.json({
      success: true,
      message: nextState.enabled
        ? 'Mode pemeliharaan berhasil diaktifkan.'
        : 'Mode pemeliharaan dinonaktifkan. Sistem kembali normal.',
      data: nextState,
    })
  } catch (err) {
    console.error('Error updating maintenance state:', err)
    return NextResponse.json(
      { error: 'Terjadi kendala saat memperbarui mode pemeliharaan.' },
      { status: 500 }
    )
  }
}


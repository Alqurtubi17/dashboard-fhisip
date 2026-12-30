import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSafeErrorMessage } from '@/lib/error-utils'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 })
    }

    const { token, otp, nim } = body

    if (!token && (!otp || !nim)) {
      return NextResponse.json(
        { error: 'Tautan verifikasi atau Kode OTP beserta NIM wajib disertakan.' },
        { status: 400 }
      )
    }

    let authTokenRecord = null

    if (token) {
      // Verifikasi via direct token dari link email
      authTokenRecord = await prisma.studentAuthToken.findFirst({
        where: {
          token: String(token).trim(),
          type: 'EMAIL_VERIFICATION',
          usedAt: null,
        },
      })
    } else if (otp && nim) {
      // Verifikasi via kode OTP 6-digit
      authTokenRecord = await prisma.studentAuthToken.findFirst({
        where: {
          nim: String(nim).trim(),
          otp: String(otp).trim(),
          type: 'EMAIL_VERIFICATION',
          usedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      })
    }

    if (!authTokenRecord) {
      return NextResponse.json(
        { error: 'Kode verifikasi atau tautan tidak valid, atau sudah pernah digunakan.' },
        { status: 400 }
      )
    }

    // Periksa masa berlaku
    if (new Date() > authTokenRecord.expiresAt) {
      return NextResponse.json(
        {
          error:
            'Kode verifikasi telah kedaluwarsa. Silakan ajukan pengiriman ulang kode verifikasi.',
          isExpired: true,
          nim: authTokenRecord.nim,
        },
        { status: 400 }
      )
    }

    // Tandai token sebagai telah digunakan
    await prisma.studentAuthToken.update({
      where: { id: authTokenRecord.id },
      data: { usedAt: new Date() },
    })

    // Aktifkan akun portal mahasiswa
    await prisma.portalMahasiswa.update({
      where: { nim: authTokenRecord.nim },
      data: {
        isVerified: true,
        emailVerifiedAt: new Date(),
      },
    })

    return NextResponse.json({
      success: true,
      message: 'Selamat! Email Anda berhasil diverifikasi dan akun telah aktif. Silakan masuk.',
      nim: authTokenRecord.nim,
    })
  } catch (error: any) {
    console.error('Error verifying email:', error)
    return NextResponse.json(
      { error: getSafeErrorMessage(error, 'Terjadi kendala saat memverifikasi email. Silakan coba kembali.') },
      { status: 500 }
    )
  }
}


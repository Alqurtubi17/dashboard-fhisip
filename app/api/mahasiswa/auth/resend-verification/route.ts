import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { sendVerificationEmail } from '@/lib/mail'
import { getSafeErrorMessage } from '@/lib/error-utils'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body || !body.nim) {
      return NextResponse.json({ error: 'NIM wajib diisi.' }, { status: 400 })
    }

    const cleanNim = String(body.nim).trim()

    const student = await prisma.portalMahasiswa.findUnique({
      where: { nim: cleanNim },
    })

    if (!student) {
      return NextResponse.json(
        { error: 'Mahasiswa dengan NIM tersebut tidak ditemukan.' },
        { status: 404 }
      )
    }

    if (student.isVerified) {
      return NextResponse.json(
        { error: 'Akun Anda sudah terverifikasi sebelumnya. Silakan langsung masuk.' },
        { status: 400 }
      )
    }

    if (!student.email) {
      return NextResponse.json(
        { error: 'Alamat email tidak terdaftar. Silakan lakukan registrasi ulang.' },
        { status: 400 }
      )
    }

    // Cek cooldown 60 detik agar tidak spam pengiriman email
    const recentToken = await prisma.studentAuthToken.findFirst({
      where: {
        nim: cleanNim,
        type: 'EMAIL_VERIFICATION',
      },
      orderBy: { createdAt: 'desc' },
    })

    if (recentToken) {
      const diffMs = Date.now() - new Date(recentToken.createdAt).getTime()
      if (diffMs < 60 * 1000) {
        const remainingSec = Math.ceil((60 * 1000 - diffMs) / 1000)
        return NextResponse.json(
          {
            error: `Mohon tunggu ${remainingSec} detik sebelum meminta pengiriman ulang kode verifikasi.`,
            cooldownSeconds: remainingSec,
          },
          { status: 429 }
        )
      }
    }

    // Nonaktifkan token lama
    await prisma.studentAuthToken.updateMany({
      where: {
        nim: cleanNim,
        type: 'EMAIL_VERIFICATION',
        usedAt: null,
      },
      data: { usedAt: new Date() },
    })

    // Buat token baru & OTP
    const verifyToken = crypto.randomBytes(32).toString('hex')
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString()
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000)

    await prisma.studentAuthToken.create({
      data: {
        nim: cleanNim,
        email: student.email,
        token: verifyToken,
        otp: otpCode,
        type: 'EMAIL_VERIFICATION',
        expiresAt,
      },
    })

    const origin = req.nextUrl.origin || 'http://localhost:3000'

    await sendVerificationEmail({
      to: student.email,
      name: student.name,
      nim: cleanNim,
      token: verifyToken,
      otp: otpCode,
      baseUrl: origin,
    })

    return NextResponse.json({
      success: true,
      message: 'Kode verifikasi baru berhasil dikirimkan ke email Anda.',
      email: student.email,
    })
  } catch (error: any) {
    console.error('Error resending verification:', error)
    return NextResponse.json(
      { error: getSafeErrorMessage(error, 'Gagal mengirim ulang kode verifikasi. Silakan coba kembali.') },
      { status: 500 }
    )
  }
}


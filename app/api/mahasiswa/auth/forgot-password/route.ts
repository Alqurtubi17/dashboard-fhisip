import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { sendPasswordResetEmail } from '@/lib/mail'
import { getSafeErrorMessage } from '@/lib/error-utils'

function maskEmail(email: string): string {
  const parts = email.split('@')
  if (parts.length !== 2) return email
  const name = parts[0]
  const domain = parts[1]
  if (name.length <= 2) {
    return `${name[0]}***@${domain}`
  }
  return `${name[0]}${'*'.repeat(Math.max(2, name.length - 2))}${name[name.length - 1]}@${domain}`
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body || !body.identifier) {
      return NextResponse.json(
        { error: 'Nomor Induk Mahasiswa (NIM) atau Alamat Email wajib diisi.' },
        { status: 400 }
      )
    }

    const cleanInput = String(body.identifier).trim()

    // Cari berdasarkan NIM atau Email
    const student = await prisma.mahasiswa.findFirst({
      where: {
        OR: [
          { nim: cleanInput },
          { email: { equals: cleanInput, mode: 'insensitive' } },
        ],
      },
    })

    if (!student) {
      return NextResponse.json(
        { error: 'Data mahasiswa dengan NIM atau Email tersebut tidak ditemukan dalam sistem.' },
        { status: 404 }
      )
    }

    if (!student.email) {
      return NextResponse.json(
        {
          error:
            'Akun Anda belum memiliki alamat email yang tersimpan. Silakan hubungi bagian akademik prodi untuk pembaruan data kontak.',
        },
        { status: 400 }
      )
    }

    // Cooldown 60 detik
    const recentToken = await prisma.studentAuthToken.findFirst({
      where: {
        nim: student.nim,
        type: 'PASSWORD_RESET',
      },
      orderBy: { createdAt: 'desc' },
    })

    if (recentToken) {
      const diffMs = Date.now() - new Date(recentToken.createdAt).getTime()
      if (diffMs < 60 * 1000) {
        const remainingSec = Math.ceil((60 * 1000 - diffMs) / 1000)
        return NextResponse.json(
          {
            error: `Mohon tunggu ${remainingSec} detik sebelum mengajukan permintaan reset password baru.`,
            cooldownSeconds: remainingSec,
          },
          { status: 429 }
        )
      }
    }

    // Nonaktifkan token reset sebelumnya
    await prisma.studentAuthToken.updateMany({
      where: {
        nim: student.nim,
        type: 'PASSWORD_RESET',
        usedAt: null,
      },
      data: { usedAt: new Date() },
    })

    // Buat token reset & OTP
    const resetToken = crypto.randomBytes(32).toString('hex')
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString()
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000) // 15 Menit

    await prisma.studentAuthToken.create({
      data: {
        nim: student.nim,
        email: student.email,
        token: resetToken,
        otp: otpCode,
        type: 'PASSWORD_RESET',
        expiresAt,
      },
    })

    const origin = req.nextUrl.origin || 'http://localhost:3000'

    await sendPasswordResetEmail({
      to: student.email,
      name: student.name,
      nim: student.nim,
      token: resetToken,
      otp: otpCode,
      baseUrl: origin,
    })

    return NextResponse.json({
      success: true,
      message: `Tautan dan kode OTP reset password telah dikirimkan ke email ${maskEmail(student.email)}.`,
      nim: student.nim,
      emailMasked: maskEmail(student.email),
    })
  } catch (error: any) {
    console.error('Error requesting password reset:', error)
    return NextResponse.json(
      { error: getSafeErrorMessage(error, 'Gagal memproses permintaan pengaturan ulang kata sandi.') },
      { status: 500 }
    )
  }
}


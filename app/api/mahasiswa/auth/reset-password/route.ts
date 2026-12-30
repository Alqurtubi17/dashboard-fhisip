import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getSafeErrorMessage } from '@/lib/error-utils'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 })
    }

    const { token, otp, nim, newPassword } = body

    if (!newPassword || String(newPassword).trim().length < 6) {
      return NextResponse.json(
        { error: 'Password baru wajib diisi dan minimal 6 karakter.' },
        { status: 400 }
      )
    }

    if (!token && (!otp || !nim)) {
      return NextResponse.json(
        { error: 'Tautan reset atau Kode OTP beserta NIM wajib disertakan.' },
        { status: 400 }
      )
    }

    let authTokenRecord = null

    if (token) {
      authTokenRecord = await prisma.studentAuthToken.findFirst({
        where: {
          token: String(token).trim(),
          type: 'PASSWORD_RESET',
          usedAt: null,
        },
      })
    } else if (otp && nim) {
      authTokenRecord = await prisma.studentAuthToken.findFirst({
        where: {
          nim: String(nim).trim(),
          otp: String(otp).trim(),
          type: 'PASSWORD_RESET',
          usedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      })
    }

    if (!authTokenRecord) {
      return NextResponse.json(
        { error: 'Kode reset password atau tautan tidak valid, atau sudah pernah digunakan.' },
        { status: 400 }
      )
    }

    if (new Date() > authTokenRecord.expiresAt) {
      return NextResponse.json(
        {
          error:
            'Kode reset password telah kedaluwarsa. Silakan ajukan permohonan reset password kembali.',
          isExpired: true,
          nim: authTokenRecord.nim,
        },
        { status: 400 }
      )
    }

    const hashedPassword = await bcrypt.hash(String(newPassword).trim(), 10)

    // Perbarui password akun portal mahasiswa dan pastikan status verified aktif
    await prisma.portalMahasiswa.update({
      where: { nim: authTokenRecord.nim },
      data: {
        password: hashedPassword,
        isVerified: true,
        emailVerifiedAt: new Date(),
      },
    })

    // Tandai token sebagai used
    await prisma.studentAuthToken.update({
      where: { id: authTokenRecord.id },
      data: { usedAt: new Date() },
    })

    return NextResponse.json({
      success: true,
      message: 'Password akun Anda berhasil diperbarui! Silakan masuk dengan password baru Anda.',
      nim: authTokenRecord.nim,
    })
  } catch (error: any) {
    console.error('Error resetting password:', error)
    return NextResponse.json(
      { error: getSafeErrorMessage(error, 'Terjadi kendala saat memperbarui kata sandi. Silakan coba kembali.') },
      { status: 500 }
    )
  }
}


import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { signStudentToken, STUDENT_COOKIE } from '@/lib/auth'
import { resolveProdiInfo } from '@/lib/prodi-codes'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid' }, { status: 400 })
    }

    const { email, nim, password } = body
    const rawIdentifier = String(email || nim || '').trim()

    if (!rawIdentifier || !password) {
      return NextResponse.json({ error: 'Email Ecampus dan Password wajib diisi' }, { status: 400 })
    }

    const cleanIdentifier = rawIdentifier.toLowerCase()
    const extractedNim = cleanIdentifier.includes('@')
      ? cleanIdentifier.split('@')[0].trim()
      : rawIdentifier
    const cleanPassword = String(password).trim()

    // Cari Akun Portal Mahasiswa di Database berdasarkan Email Ecampus atau NIM
    const student = await prisma.portalMahasiswa.findFirst({
      where: {
        OR: [
          { email: { equals: cleanIdentifier, mode: 'insensitive' } },
          { nim: extractedNim },
        ],
      },
    })

    // Pesan kesalahan generik agar tidak membocorkan keberadaan akun
    const INVALID_CREDENTIALS_MSG = 'Email Ecampus atau password tidak sesuai. Silakan periksa kembali.'

    if (!student) {
      return NextResponse.json({ error: INVALID_CREDENTIALS_MSG }, { status: 401 })
    }

    let isPasswordValid = false

    if (student.password) {
      isPasswordValid = await bcrypt.compare(cleanPassword, student.password)
    } else {
      return NextResponse.json(
        {
          error:
            'Email Ecampus atau password tidak sesuai, atau akun belum diaktivasi melalui halaman Registrasi.',
        },
        { status: 401 }
      )
    }

    if (!isPasswordValid) {
      return NextResponse.json({ error: INVALID_CREDENTIALS_MSG }, { status: 401 })
    }

    // Cek status verifikasi email
    if (student.isVerified === false) {
      return NextResponse.json(
        {
          error:
            'Akun Anda belum diverifikasi. Silakan lakukan verifikasi email terlebih dahulu.',
          needsVerification: true,
          nim: student.nim,
          email: student.email,
        },
        { status: 403 }
      )
    }

    // Update lastLoginAt & ambil data akademik ringkas dari master mahasiswa
    const [, masterStudent] = await Promise.all([
      prisma.portalMahasiswa.update({
        where: { nim: student.nim },
        data: { lastLoginAt: new Date() },
      }),
      prisma.mahasiswa.findUnique({
        where: { nim: student.nim },
        select: { semester: true, status: true, ipk: true },
      }),
    ])

    // Resolusi kode prodi resmi (FSIH, FSAP, FSAB, FSIP, FSIK, FSSO, FSSI, FSSP)
    const prodiInfo = resolveProdiInfo(student.prodiCode) || resolveProdiInfo(student.prodi)
    const officialProdiCode = prodiInfo?.officialCode || student.prodiCode || 'FSIH'

    // Buat Student Session Token
    const studentToken = await signStudentToken({
      nim: student.nim,
      name: student.name,
      prodiCode: officialProdiCode,
      prodi: prodiInfo?.name || student.prodi,
      role: 'mahasiswa',
    })

    const response = NextResponse.json({
      success: true,
      message: 'Login berhasil. Selamat datang di Portal Mahasiswa.',
      student: {
        nim: student.nim,
        name: student.name,
        prodi: prodiInfo?.name || student.prodi,
        prodiCode: officialProdiCode,
        semester: masterStudent?.semester ?? 1,
        status: masterStudent?.status || 'Aktif',
        ipk: masterStudent?.ipk || '0.00',
        kurikulum: student.kurikulum || '2024',
      },
    })

    // Set secure cookie
    response.cookies.set(STUDENT_COOKIE, studentToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60, // 24 jam
    })

    return response
  } catch (error: any) {
    console.error('Error during student login:', error)
    return NextResponse.json({ error: 'Terjadi gangguan koneksi server' }, { status: 500 })
  }
}


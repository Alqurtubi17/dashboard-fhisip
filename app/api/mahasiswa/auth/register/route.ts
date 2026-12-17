import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { sendVerificationEmail } from '@/lib/mail'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { fetchUtApi } from '@/lib/ut-api-client'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Data permintaan tidak valid.' }, { status: 400 })
    }

    const { nim, email, password, name, prodiCode } = body

    if (!nim || !email || !password) {
      return NextResponse.json(
        { error: 'NIM, Email, dan Password wajib diisi.' },
        { status: 400 }
      )
    }

    const cleanNim = String(nim).trim()
    const cleanEmail = String(email).trim().toLowerCase()
    const cleanPassword = String(password).trim()
    const cleanName = String(name || '').trim()

    // Validasi format email sederhana
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(cleanEmail)) {
      return NextResponse.json({ error: 'Format alamat email tidak valid.' }, { status: 400 })
    }

    // Validasi panjang password minimal 6 karakter
    if (cleanPassword.length < 6) {
      return NextResponse.json(
        { error: 'Password minimal terdiri dari 6 karakter.' },
        { status: 400 }
      )
    }

    // Resolusi Program Studi jika diberikan
    const pInfo = prodiCode ? resolveProdiInfo(prodiCode) : null
    const officialProdiCode = pInfo?.officialCode || 'FSIH'
    const officialProdiName = pInfo?.name || 'S1 Ilmu Hukum'

    // Cek apakah email sudah digunakan oleh NIM lain
    const emailOwner = await prisma.mahasiswa.findFirst({
      where: {
        email: { equals: cleanEmail, mode: 'insensitive' },
        nim: { not: cleanNim },
      },
      select: { nim: true },
    })

    if (emailOwner) {
      return NextResponse.json(
        { error: 'Alamat email ini sudah digunakan oleh akun mahasiswa lain.' },
        { status: 409 }
      )
    }

    // Cek apakah mahasiswa sudah ada di database
    const existingStudent = await prisma.mahasiswa.findUnique({
      where: { nim: cleanNim },
    })

    // Validasi FHISIP: Jika NIM terdeteksi di database lokal bukan prodi FHISIP, tolak registrasi
    if (existingStudent) {
      const detectedProdi =
        resolveProdiInfo(existingStudent.prodiCode) || resolveProdiInfo(existingStudent.prodi)
      if ((existingStudent.prodiCode || existingStudent.prodi) && !detectedProdi) {
        return NextResponse.json(
          {
            error:
              'Pengajuan khusus mahasiswa FHISIP. NIM Anda terdeteksi bukan berasal dari Program Studi di FHISIP Universitas Terbuka.',
            notFhisip: true,
          },
          { status: 403 }
        )
      }
    } else {
      // Cek ke API SRS UT (LKAM) jika NIM belum ada di DB lokal untuk mendeteksi prodi aslinya
      try {
        const lkamRes = await fetchUtApi('UO_Z4X_MS_ZDE', { nim: cleanNim })
        const header = lkamRes.data?.data?.[0]?.header
        const rawProdi =
          header?.kode_program_studi ||
          header?.nama_program_studi ||
          header?.prodi ||
          header?.namaprodi
        if (rawProdi && !resolveProdiInfo(String(rawProdi))) {
          return NextResponse.json(
            {
              error:
                'Pengajuan khusus mahasiswa FHISIP. NIM Anda terdeteksi bukan berasal dari Program Studi di FHISIP Universitas Terbuka.',
              notFhisip: true,
            },
            { status: 403 }
          )
        }
      } catch {
        // Jika SRS tidak dapat dijangkau saat registrasi, lanjutkan dengan pilihan prodi FHISIP
      }
    }

    const hashedPassword = await bcrypt.hash(cleanPassword, 10)

    let studentName = cleanName || 'Mahasiswa UT'

    if (existingStudent) {
      // Jika akun sudah pernah diverifikasi dan memiliki password
      if (existingStudent.isVerified && existingStudent.password) {
        return NextResponse.json(
          {
            error:
              'Akun dengan NIM ini sudah terdaftar dan aktif. Silakan masuk atau gunakan fitur Lupa Password.',
          },
          { status: 400 }
        )
      }

      // Cegah pengambilalihan akun yang sedang menunggu verifikasi dengan email berbeda
      if (
        existingStudent.password &&
        !existingStudent.isVerified &&
        existingStudent.email &&
        existingStudent.email.toLowerCase() !== cleanEmail
      ) {
        return NextResponse.json(
          {
            error:
              'Akun dengan NIM ini sedang menunggu verifikasi dengan alamat email lain. Silakan selesaikan verifikasi atau hubungi bagian akademik.',
          },
          { status: 409 }
        )
      }

      studentName = existingStudent.name || cleanName || 'Mahasiswa UT'

      // Perbarui email, password, dan tandai belum diverifikasi
      await prisma.mahasiswa.update({
        where: { nim: cleanNim },
        data: {
          email: cleanEmail,
          password: hashedPassword,
          isVerified: false,
          name: studentName,
        },
      })
    } else {
      // Buat akun mahasiswa baru
      studentName = cleanName || `Mahasiswa ${cleanNim}`
      await prisma.mahasiswa.create({
        data: {
          nim: cleanNim,
          name: studentName,
          email: cleanEmail,
          password: hashedPassword,
          prodi: officialProdiName,
          prodiCode: officialProdiCode,
          semester: 1,
          status: 'Aktif',
          kurikulum: '2024',
          isVerified: false,
        },
      })
    }

    // Nonaktifkan token verifikasi lama jika ada
    await prisma.studentAuthToken.updateMany({
      where: {
        nim: cleanNim,
        type: 'EMAIL_VERIFICATION',
        usedAt: null,
      },
      data: {
        usedAt: new Date(),
      },
    })

    // Buat token acak aman dan kode OTP 6-digit
    const verifyToken = crypto.randomBytes(32).toString('hex')
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString()
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000) // 30 Menit

    await prisma.studentAuthToken.create({
      data: {
        nim: cleanNim,
        email: cleanEmail,
        token: verifyToken,
        otp: otpCode,
        type: 'EMAIL_VERIFICATION',
        expiresAt,
      },
    })

    // Dapatkan base URL dari request
    const origin = req.nextUrl.origin || 'http://localhost:3000'

    // Kirim email verifikasi
    await sendVerificationEmail({
      to: cleanEmail,
      name: studentName,
      nim: cleanNim,
      token: verifyToken,
      otp: otpCode,
      baseUrl: origin,
    })

    return NextResponse.json({
      success: true,
      message:
        'Registrasi berhasil! Kode verifikasi dan tautan aktivasi telah dikirimkan ke alamat email Anda.',
      nim: cleanNim,
      email: cleanEmail,
    })
  } catch (error: any) {
    console.error('Error registering student:', error)
    return NextResponse.json(
      { error: error?.message || 'Terjadi kesalahan sistem saat memproses registrasi.' },
      { status: 500 }
    )
  }
}


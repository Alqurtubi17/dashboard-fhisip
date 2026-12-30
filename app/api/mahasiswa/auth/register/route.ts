import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { sendVerificationEmail } from '@/lib/mail'
import { resolveProdiInfo } from '@/lib/prodi-codes'
import { checkStudentSrsEligibility } from '@/lib/srs-student-lookup'
import { getSafeErrorMessage } from '@/lib/error-utils'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Data permintaan tidak valid.' }, { status: 400 })
    }

    const { email, password } = body

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email Ecampus dan Password wajib diisi.' },
        { status: 400 }
      )
    }

    const cleanEmail = String(email).trim().toLowerCase()
    const cleanPassword = String(password).trim()

    // Validasi format Email Ecampus UT: <nim>@ecampus.ut.ac.id
    if (!cleanEmail.endsWith('@ecampus.ut.ac.id')) {
      return NextResponse.json(
        { error: 'Registrasi wajib menggunakan Email Ecampus resmi Universitas Terbuka (@ecampus.ut.ac.id).' },
        { status: 400 }
      )
    }

    const cleanNim = cleanEmail.split('@')[0].trim()
    if (!cleanNim || cleanNim.length < 5 || !/^[a-z0-9]+$/i.test(cleanNim)) {
      return NextResponse.json(
        { error: 'Format Email Ecampus tidak valid. Pastikan bagian sebelum @ adalah NIM Anda.' },
        { status: 400 }
      )
    }

    // Validasi panjang password minimal 6 karakter
    if (cleanPassword.length < 6) {
      return NextResponse.json(
        { error: 'Password minimal terdiri dari 6 karakter.' },
        { status: 400 }
      )
    }

    // Cek apakah email sudah digunakan oleh NIM lain di akun portal
    const emailOwner = await prisma.portalMahasiswa.findFirst({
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

    // Cek apakah akun portal sudah ada di database lokal
    const existingStudent = await prisma.portalMahasiswa.findUnique({
      where: { nim: cleanNim },
    })

    const srsCheck = await checkStudentSrsEligibility(cleanNim)

    if (srsCheck.notFhisip) {
      return NextResponse.json(
        {
          error:
            'Pengajuan khusus mahasiswa FHISIP. NIM Anda bukan berasal dari Program Studi di FHISIP Universitas Terbuka.',
          notFhisip: true,
        },
        { status: 403 }
      )
    }

    if (!srsCheck.found) {
      return NextResponse.json(
        {
          error:
            'Data mahasiswa dengan Email Ecampus tersebut tidak ditemukan pada data akademik FHISIP Universitas Terbuka.',
        },
        { status: 404 }
      )
    }

    const detectedName = srsCheck.name
    const detectedProdiRaw = srsCheck.prodiCode || srsCheck.prodiName
    const detectedProdiInfo = detectedProdiRaw ? resolveProdiInfo(detectedProdiRaw) : null

    const officialProdiCode = detectedProdiInfo?.officialCode || 'FSIH'
    const officialProdiName = detectedProdiInfo?.name || detectedProdiRaw || 'S1 Ilmu Hukum'
    const hashedPassword = await bcrypt.hash(cleanPassword, 10)
    const studentName = detectedName || `Mahasiswa ${cleanNim}`

    if (existingStudent) {
      if (existingStudent.isVerified && existingStudent.password) {
        return NextResponse.json(
          {
            error:
              'Akun dengan Email Ecampus ini sudah terdaftar dan aktif. Silakan masuk atau gunakan fitur Lupa Password.',
          },
          { status: 400 }
        )
      }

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

      await prisma.portalMahasiswa.update({
        where: { nim: cleanNim },
        data: {
          email: cleanEmail,
          password: hashedPassword,
          isVerified: false,
          name: studentName,
          prodi: officialProdiName,
          prodiCode: officialProdiCode,
        },
      })
    } else {
      await prisma.portalMahasiswa.create({
        data: {
          nim: cleanNim,
          name: studentName,
          email: cleanEmail,
          password: hashedPassword,
          prodi: officialProdiName,
          prodiCode: officialProdiCode,
          kurikulum: '2024',
          isVerified: false,
        },
      })
    }

    // Pastikan data induk mahasiswa tersedia untuk relasi pengajuan akademik
    await prisma.mahasiswa.upsert({
      where: { nim: cleanNim },
      update: {},
      create: {
        nim: cleanNim,
        name: studentName,
        prodi: officialProdiName,
        prodiCode: officialProdiCode,
        semester: 1,
        status: 'Aktif',
        kurikulum: '2024',
      },
    })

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
      { error: getSafeErrorMessage(error, 'Terjadi kendala saat memproses pendaftaran. Silakan coba kembali.') },
      { status: 500 }
    )
  }
}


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

    // Cek apakah mahasiswa sudah ada di database lokal
    const existingStudent = await prisma.mahasiswa.findUnique({
      where: { nim: cleanNim },
    })

    let detectedName = existingStudent?.name || ''
    let detectedProdiRaw = existingStudent?.prodiCode || existingStudent?.prodi || ''
    let detectedProdiInfo = detectedProdiRaw ? resolveProdiInfo(detectedProdiRaw) : null

    if (existingStudent) {
      // Jika sudah ada di DB lokal dan prodi terdeteksi bukan FHISIP -> tolak
      if (detectedProdiRaw && !detectedProdiInfo) {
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
      // Deteksi otomatis data pribadi & prodi dari API SRS UT (LKAM) menggunakan NIM dari Email Ecampus
      let foundInSrs = false
      try {
        const lkamRes = await fetchUtApi('UO_Z4X_MS_ZDE', { nim: cleanNim })
        const header = lkamRes.data?.data?.[0]?.header
        if (header) {
          foundInSrs = true
          detectedName = String(header.nama || header.nama_mahasiswa || '').trim()
          const rawProdi = String(
            header.kode_program_studi ||
              header.nama_program_studi ||
              header.prodi ||
              header.namaprodi ||
              ''
          ).trim()
          detectedProdiRaw = rawProdi
          detectedProdiInfo = rawProdi ? resolveProdiInfo(rawProdi) : null

          if (rawProdi && !detectedProdiInfo) {
            return NextResponse.json(
              {
                error:
                  'Pengajuan khusus mahasiswa FHISIP. NIM Anda terdeteksi bukan berasal dari Program Studi di FHISIP Universitas Terbuka.',
                notFhisip: true,
              },
              { status: 403 }
            )
          }
        }
      } catch {
        // Abaikan jika SRS sedang tidak dapat dijangkau
      }

      if (!foundInSrs) {
        return NextResponse.json(
          {
            error:
              'Data mahasiswa dengan Email Ecampus tersebut tidak ditemukan pada pangkalan data FHISIP Universitas Terbuka.',
          },
          { status: 404 }
        )
      }
    }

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


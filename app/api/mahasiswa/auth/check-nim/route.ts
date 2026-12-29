import { NextRequest, NextResponse } from 'next/server'
import { checkStudentSrsEligibility } from '@/lib/srs-student-lookup'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const nim = String(searchParams.get('nim') || '').trim()

    if (!nim || nim.length < 5 || !/^[a-z0-9]+$/i.test(nim)) {
      return NextResponse.json({ error: 'Format NIM tidak valid.' }, { status: 400 })
    }

    const result = await checkStudentSrsEligibility(nim)

    if (result.notFhisip) {
      return NextResponse.json(
        {
          success: false,
          notFhisip: true,
          error:
            'Pendaftaran ini khusus mahasiswa FHISIP. NIM Anda bukan berasal dari Program Studi di FHISIP Universitas Terbuka.',
        },
        { status: 403 }
      )
    }

    if (result.alreadyRegistered) {
      return NextResponse.json(
        {
          success: false,
          alreadyRegistered: true,
          error: 'Akun dengan Email Ecampus ini sudah terdaftar dan aktif. Silakan masuk ke portal.',
        },
        { status: 409 }
      )
    }

    if (!result.found) {
      return NextResponse.json(
        {
          success: false,
          found: false,
          error: 'Data mahasiswa dengan NIM tersebut tidak ditemukan.',
        },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      found: true,
      name: result.name,
      prodiName: result.prodiName,
    })
  } catch {
    return NextResponse.json({ error: 'Gagal memeriksa data mahasiswa.' }, { status: 500 })
  }
}

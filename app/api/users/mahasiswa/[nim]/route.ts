import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { createAuditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: { nim: string } }) {
  try {
    const nim = decodeURIComponent(params.nim).trim()
    const body = await req.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Permintaan tidak valid' }, { status: 400 })
    }

    const existing = await prisma.mahasiswa.findUnique({ where: { nim } })
    if (!existing) {
      return NextResponse.json({ error: 'Data mahasiswa tidak ditemukan' }, { status: 404 })
    }

    const updateData: Record<string, any> = {}

    if (typeof body.name === 'string' && body.name.trim().length > 0) {
      updateData.name = body.name.trim()
    }

    if (typeof body.email === 'string') {
      const cleanEmail = body.email.trim().toLowerCase()
      if (cleanEmail.length > 0) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(cleanEmail)) {
          return NextResponse.json({ error: 'Format alamat email tidak valid' }, { status: 400 })
        }
        updateData.email = cleanEmail
      } else {
        updateData.email = null
      }
    }

    if (typeof body.isVerified === 'boolean') {
      updateData.isVerified = body.isVerified
      if (body.isVerified && !existing.emailVerifiedAt) {
        updateData.emailVerifiedAt = new Date()
      } else if (!body.isVerified) {
        updateData.emailVerifiedAt = null
      }
    }

    if (typeof body.password === 'string' && body.password.trim().length > 0) {
      const cleanPass = body.password.trim()
      if (cleanPass.length < 6) {
        return NextResponse.json({ error: 'Password baru minimal 6 karakter' }, { status: 400 })
      }
      updateData.password = await bcrypt.hash(cleanPass, 10)
    }

    const updated = await prisma.mahasiswa.update({
      where: { nim },
      data: updateData,
      select: {
        nim: true,
        name: true,
        email: true,
        prodi: true,
        prodiCode: true,
        isVerified: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
      },
    })

    const hasPasswordChange = Boolean(updateData.password)
    await createAuditLog(
      `EDIT_AKUN_MAHASISWA: ${updated.nim} (${updated.name})${hasPasswordChange ? ' [Password Diperbarui]' : ''}`,
      req
    )

    return NextResponse.json({
      success: true,
      message: `Akun mahasiswa ${updated.nim} berhasil diperbarui.`,
      data: updated,
    })
  } catch (error) {
    console.error('Error updating student account:', error)
    return NextResponse.json({ error: 'Gagal memperbarui akun mahasiswa' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { nim: string } }) {
  try {
    const nim = decodeURIComponent(params.nim).trim()
    const existing = await prisma.mahasiswa.findUnique({
      where: { nim },
      include: {
        _count: {
          select: { pengajuanPengguguran: true },
        },
      },
    })

    if (!existing) {
      return NextResponse.json({ error: 'Akun mahasiswa tidak ditemukan' }, { status: 404 })
    }

    // Hapus seluruh token verifikasi/reset milik mahasiswa ini
    await prisma.studentAuthToken.deleteMany({
      where: { nim },
    })

    if (existing._count.pengajuanPengguguran === 0) {
      await prisma.mahasiswa.delete({ where: { nim } })
      await createAuditLog(`HAPUS_AKUN_MAHASISWA: ${nim} (${existing.name})`, req)

      return NextResponse.json({
        success: true,
        mode: 'deleted',
        message: `Akun mahasiswa ${nim} (${existing.name}) berhasil dihapus.`,
      })
    }

    // Jika mahasiswa memiliki riwayat pengajuan akademik, hapus kredensial login & email portal
    // agar akun tidak bisa digunakan masuk namun integritas data pengajuan tetap terjaga.
    await prisma.mahasiswa.update({
      where: { nim },
      data: {
        password: null,
        email: null,
        isVerified: false,
        emailVerifiedAt: null,
        lastLoginAt: null,
      },
    })

    await createAuditLog(`HAPUS_AKSES_PORTAL_MAHASISWA: ${nim} (${existing.name})`, req)

    return NextResponse.json({
      success: true,
      mode: 'credentials_cleared',
      message: `Akun portal mahasiswa ${nim} berhasil dihapus (riwayat pengajuan akademik tetap tersimpan).`,
    })
  } catch (error) {
    console.error('Error deleting student account:', error)
    return NextResponse.json({ error: 'Gagal menghapus akun mahasiswa' }, { status: 500 })
  }
}

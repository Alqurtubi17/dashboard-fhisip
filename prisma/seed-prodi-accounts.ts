import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { OFFICIAL_PRODI_LIST } from '../lib/prodi-codes'

const prisma = new PrismaClient()

async function main() {
  // Pastikan role 'kaprodi' tersedia
  const kaprodiRole = await prisma.role.upsert({
    where: { slug: 'kaprodi' },
    update: {},
    create: { name: 'Kaprodi', slug: 'kaprodi', isSystem: false },
  })

  // Pastikan role kaprodi memiliki permission akses menu akademik & dashboard
  const requiredPerms = await prisma.permission.findMany({
    where: {
      OR: [
        { module: 'dashboard', action: 'view' },
        { module: 'mahasiswa', action: 'view' },
        { module: 'akademik', action: { in: ['view', 'approve', 'export'] } },
      ],
    },
  })

  if (requiredPerms.length > 0) {
    await prisma.rolePermission.createMany({
      data: requiredPerms.map((p) => ({
        roleId: kaprodiRole.id,
        permissionId: p.id,
      })),
      skipDuplicates: true,
    })
  }

  const passwordHash = await bcrypt.hash('Prodi123!', 10)

  const createdAccounts: Array<{ prodiCode: string; prodiName: string; email: string; name: string }> = []

  for (const prodi of OFFICIAL_PRODI_LIST) {
    const email = `kaprodi.${prodi.officialCode.toLowerCase()}@kampus.ac.id`
    const name = `Kaprodi ${prodi.name}`

    await prisma.user.upsert({
      where: { email },
      update: {
        name,
        roleId: kaprodiRole.id,
        prodiCode: prodi.officialCode,
      },
      create: {
        name,
        email,
        password: passwordHash,
        roleId: kaprodiRole.id,
        prodiCode: prodi.officialCode,
      },
    })

    createdAccounts.push({
      prodiCode: prodi.officialCode,
      prodiName: prodi.name,
      email,
      name,
    })
  }

  console.log('Berhasil membuat/memperbarui 9 akun Program Studi:')
  console.table(createdAccounts)
}

main()
  .catch((e) => {
    console.error('Gagal seeding akun 9 prodi:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

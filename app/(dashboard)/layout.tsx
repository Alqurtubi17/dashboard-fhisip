import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getRolePermissionKeys, filterMenuByPermissions } from '@/lib/permissions'
import DashboardShell from '@/components/layout/dashboard-shell'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const headerList = headers()
  const userId = headerList.get('x-user-id')
  if (!userId) redirect('/login')

  const user = await prisma.user.findUnique({
    where: { id: userId! },
    include: { role: true },
  })
  if (!user) redirect('/login')

  const [permissionKeys, menuTree] = await Promise.all([
    getRolePermissionKeys(user.roleId),
    prisma.menu.findMany({
      where: { parentId: null },
      include: { children: { orderBy: { sort: 'asc' } } },
      orderBy: { sort: 'asc' },
    }),
  ])

  const visibleMenus = filterMenuByPermissions(menuTree as any, permissionKeys)

  // Branch khusus: hanya tampilkan Pengguguran Mata Kuliah dan Pengaturan Akses
  const ALLOWED_BRANCH_URLS = new Set([
    '/akademik/pengguguran',
    '/roles',
    '/menus',
    '/users',
    '/api-configs',
    '/audit',
    ...(user.role.slug === 'superadmin' ? ['/maintenance-admin'] : []),
  ])

  const scopedMenus = visibleMenus
    .map((m) => {
      if (m.children && m.children.length > 0) {
        const filteredChildren = (m.children as Array<{ url?: string | null }>).filter(
          (c) => Boolean(c.url && ALLOWED_BRANCH_URLS.has(c.url))
        )
        if (filteredChildren.length === 0) return null
        return { ...m, children: filteredChildren }
      }
      return m.url && ALLOWED_BRANCH_URLS.has(m.url) ? m : null
    })
    .filter((m): m is NonNullable<typeof m> => m !== null)

  return (
    <DashboardShell menus={scopedMenus as any} user={{ name: user.name, role: user.role.name, roleSlug: user.role.slug }}>
      {children}
    </DashboardShell>
  )
}

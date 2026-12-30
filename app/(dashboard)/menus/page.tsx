'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import * as Icons from 'lucide-react'
import { Plus, Trash2, Pencil, X, ChevronRight, GripVertical } from 'lucide-react'
import { PageBanner } from '@/components/ui/page-banner'

type Menu = {
  id: string
  name: string
  icon: string | null
  url: string | null
  parentId: string | null
  sort: number
  permissionKey: string | null
  children: Menu[]
}

const menuSchema = z.object({
  name: z.string().min(1, 'Nama menu wajib diisi'),
  icon: z.string().optional(),
  url: z.string().optional(),
  parentId: z.string().optional(),
  sort: z.coerce.number().optional(),
  permissionKey: z.string().optional(),
})
type MenuForm = z.infer<typeof menuSchema>

const COMMON_ICONS = [
  'LayoutDashboard', 'GraduationCap', 'Users', 'BookOpen', 'Calendar', 'FileText',
  'Award', 'Wallet', 'Trophy', 'Users2', 'UserCheck', 'FileBarChart', 'Settings',
  'Shield', 'Menu', 'UserCog', 'History', 'Star', 'BookMarked', 'ClipboardList',
]

function DynamicIcon({ name, className }: { name: string | null; className?: string }) {
  const Icon = (name && (Icons as any)[name]) || Icons.Circle
  return <Icon className={className} />
}

export default function MenusPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [menus, setMenus] = useState<Menu[]>([])
  const [loading, setLoading] = useState(true)
  const [savingOrder, setSavingOrder] = useState(false)
  const [dragItem, setDragItem] = useState<{ id: string; parentId: string | null } | null>(null)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Menu | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Menu | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3500)
  }

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<MenuForm>({ resolver: zodResolver(menuSchema) })

  const load = async (silent = false) => {
    if (!silent) setLoading(true)
    const res = await fetch('/api/menus', { cache: 'no-store' })
    setMenus(await res.json())
    setLoading(false)
  }

  useEffect(() => {
    setMounted(true)
    load()
  }, [])

  const openCreate = (parentId?: string) => {
    reset({ name: '', icon: 'Circle', url: '', parentId: parentId ?? '', sort: 0, permissionKey: '' })
    setEditing(null)
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (menu: Menu) => {
    reset({
      name: menu.name,
      icon: menu.icon ?? 'Circle',
      url: menu.url ?? '',
      parentId: menu.parentId ?? '',
      sort: menu.sort,
      permissionKey: menu.permissionKey ?? '',
    })
    setEditing(menu)
    setError(null)
    setModalOpen(true)
  }

  const onSubmit = async (data: MenuForm) => {
    setError(null)
    const payload = {
      ...data,
      parentId: data.parentId || null,
      sort: data.sort ?? 0,
    }
    const res = await fetch(editing ? `/api/menus/${editing.id}` : '/api/menus', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error ?? 'Gagal menyimpan menu')
      return
    }
    setModalOpen(false)
    void load(true)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    const deletedId = deleteTarget.id
    const res = await fetch(`/api/menus/${deletedId}`, { method: 'DELETE' })
    const json = await res.json()
    if (!res.ok) {
      showToast(json.error ?? 'Gagal menghapus menu', 'error')
      setDeleteTarget(null)
      return
    }
    setMenus((prev) =>
      prev
        .filter((m) => m.id !== deletedId)
        .map((m) => ({ ...m, children: m.children.filter((c) => c.id !== deletedId) }))
    )
    setDeleteTarget(null)
    void load(true)
  }

  const selectedIcon = watch('icon')

  const getParentPrefix = (parent: Menu): string | null => {
    if (parent.url && parent.url.startsWith('/')) {
      const seg = parent.url.split('/').filter(Boolean)[0]
      if (seg) return seg
    }
    const lower = parent.name.toLowerCase()
    if (lower.includes('akademik')) return 'akademik'
    if (lower.includes('kemahasiswaan')) return 'kemahasiswaan'
    return null
  }

  const adjustChildUrlForParent = (currentUrl: string | null, parent: Menu): string | null => {
    if (!currentUrl || !currentUrl.startsWith('/')) return currentUrl
    const parentPrefix = getParentPrefix(parent)
    if (!parentPrefix) return currentUrl
    const segments = currentUrl.split('/').filter(Boolean)
    // Hanya sesuaikan URL modul 2+ segmen (mis. /akademik/kelas -> /kemahasiswaan/kelas)
    if (segments.length >= 2 && (segments[0] === 'akademik' || segments[0] === 'kemahasiswaan')) {
      return `/${parentPrefix}/${segments.slice(1).join('/')}`
    }
    return currentUrl
  }

  const persistMenuOrder = async (nextMenus: Menu[]) => {
    const updates: Array<{ id: string; parentId: string | null; sort: number; url?: string | null }> = []
    const normalizedMenus = nextMenus.map((m, idx) => {
      updates.push({ id: m.id, parentId: null, sort: idx + 1 })
      const nextChildren = m.children.map((c, cIdx) => {
        const nextUrl = adjustChildUrlForParent(c.url, m)
        updates.push({
          id: c.id,
          parentId: m.id,
          sort: cIdx + 1,
          ...(nextUrl !== c.url ? { url: nextUrl } : {}),
        })
        return nextUrl !== c.url ? { ...c, url: nextUrl } : c
      })
      return { ...m, children: nextChildren }
    })

    setMenus(normalizedMenus)
    try {
      setSavingOrder(true)
      const res = await fetch('/api/menus', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
      })
      if (res.ok) {
        router.refresh()
      } else {
        load()
      }
    } catch {
      load()
    } finally {
      setSavingOrder(false)
    }
  }

  const removeItemFromTree = (list: Menu[], targetId: string): { item: Menu | null; nextList: Menu[] } => {
    let found: Menu | null = null
    const nextList: Menu[] = []
    for (const m of list) {
      if (m.id === targetId) {
        found = { ...m }
        continue
      }
      const nextChildren: Menu[] = []
      for (const c of m.children || []) {
        if (c.id === targetId) {
          found = { ...c, children: c.children || [] }
          continue
        }
        nextChildren.push(c)
      }
      nextList.push({ ...m, children: nextChildren })
    }
    return { item: found, nextList }
  }

  const handleDropOnParent = async (targetParentId: string, asChild: boolean) => {
    if (!dragItem || dragItem.id === targetParentId) {
      setDragItem(null)
      setDropTargetId(null)
      return
    }

    const { item, nextList } = removeItemFromTree(menus, dragItem.id)
    if (!item) {
      setDragItem(null)
      setDropTargetId(null)
      return
    }

    // Jika item punya anak, hanya bisa dipindah di level menu utama
    if ((item.children?.length ?? 0) > 0 && asChild) {
      setDragItem(null)
      setDropTargetId(null)
      return
    }

    if (asChild) {
      const updated = nextList.map((m) => {
        if (m.id !== targetParentId) return m
        return {
          ...m,
          children: [...m.children, { ...item, parentId: targetParentId, children: [] }],
        }
      })
      setDragItem(null)
      setDropTargetId(null)
      await persistMenuOrder(updated)
      return
    }

    const targetIndex = nextList.findIndex((m) => m.id === targetParentId)
    const promoted: Menu = { ...item, parentId: null, children: item.children || [] }
    if (targetIndex === -1) {
      nextList.push(promoted)
    } else {
      nextList.splice(targetIndex, 0, promoted)
    }

    setDragItem(null)
    setDropTargetId(null)
    await persistMenuOrder(nextList)
  }

  const handleDropOnChild = async (targetParentId: string, targetChildId: string) => {
    if (!dragItem || dragItem.id === targetChildId) {
      setDragItem(null)
      setDropTargetId(null)
      return
    }

    const { item, nextList } = removeItemFromTree(menus, dragItem.id)
    if (!item || (item.children?.length ?? 0) > 0) {
      setDragItem(null)
      setDropTargetId(null)
      return
    }

    const updated = nextList.map((m) => {
      if (m.id !== targetParentId) return m
      const nextChildren = [...m.children]
      const targetIdx = nextChildren.findIndex((c) => c.id === targetChildId)
      const movedChild: Menu = { ...item, parentId: targetParentId, children: [] }
      if (targetIdx === -1) {
        nextChildren.push(movedChild)
      } else {
        nextChildren.splice(targetIdx, 0, movedChild)
      }
      return { ...m, children: nextChildren }
    })

    setDragItem(null)
    setDropTargetId(null)
    await persistMenuOrder(updated)
  }

  return (
    <div className="space-y-6">
      <PageBanner
        title="Manajemen Menu"
        description="Atur susunan navigasi serta hak akses tampilan menu pada sistem administrasi FHISIP Universitas Terbuka."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Seret ikon titik enam untuk mengubah urutan atau memindahkan submenu.
          {savingOrder && <span className="ml-2 text-[#002B49] font-semibold">Menyimpan urutan...</span>}
        </p>
        <button
          onClick={() => openCreate()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#003B64] text-white font-semibold text-xs transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Menu Induk</span>
        </button>
      </div>

      <div className="card divide-y divide-slate-100">
        {loading && <div className="px-5 py-6 text-center text-slate-400 text-sm">Memuat data...</div>}
        {!loading && menus.length === 0 && (
          <div className="px-5 py-6 text-center text-slate-400 text-sm">Belum ada menu.</div>
        )}
        {menus.map((menu) => (
          <div
            key={menu.id}
            draggable
            onDragStart={(e) => {
              e.stopPropagation()
              setDragItem({ id: menu.id, parentId: null })
            }}
            onDragEnd={() => {
              setDragItem(null)
              setDropTargetId(null)
            }}
            onDragOver={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (dragItem && dragItem.id !== menu.id) {
                setDropTargetId(menu.id)
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              e.stopPropagation()
              const isSubmenuMove = Boolean(dragItem?.parentId) && e.shiftKey
              handleDropOnParent(menu.id, isSubmenuMove)
            }}
            className={`p-4 transition ${
              dragItem?.id === menu.id ? 'opacity-50 bg-slate-50' : ''
            } ${dropTargetId === menu.id ? 'ring-2 ring-inset ring-[#002B49] bg-blue-50/40' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 shrink-0"
                  title="Seret untuk memindahkan posisi menu"
                >
                  <GripVertical className="w-4 h-4" />
                </span>
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <DynamicIcon name={menu.icon} className="w-4 h-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-slate-700 truncate">{menu.name}</p>
                  <p className="text-xs text-slate-400 truncate">
                    {menu.url || '(grup menu)'} {menu.permissionKey && `• ${menu.permissionKey}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {dragItem && dragItem.id !== menu.id && !menus.find((x) => x.id === dragItem.id)?.children.length && (
                  <button
                    type="button"
                    onDragOver={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setDropTargetId(`sub-${menu.id}`)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      handleDropOnParent(menu.id, true)
                    }}
                    className={`px-2.5 py-1 rounded-lg border border-dashed text-[11px] font-semibold transition ${
                      dropTargetId === `sub-${menu.id}`
                        ? 'border-[#002B49] bg-[#002B49] text-white'
                        : 'border-blue-300 bg-blue-50 text-blue-700'
                    }`}
                  >
                    Jadikan Submenu
                  </button>
                )}
                <button
                  onClick={() => openCreate(menu.id)}
                  className="text-xs text-primary hover:underline px-2 py-1"
                >
                  + Submenu
                </button>
                <button onClick={() => openEdit(menu)} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setDeleteTarget(menu)}
                  className="p-2 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {menu.children.length > 0 && (
              <div className="mt-3 ml-12 space-y-2">
                {menu.children.map((child) => (
                  <div
                    key={child.id}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation()
                      setDragItem({ id: child.id, parentId: menu.id })
                    }}
                    onDragEnd={() => {
                      setDragItem(null)
                      setDropTargetId(null)
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      if (dragItem && dragItem.id !== child.id) {
                        setDropTargetId(child.id)
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      handleDropOnChild(menu.id, child.id)
                    }}
                    className={`flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2 transition ${
                      dragItem?.id === child.id ? 'opacity-50' : ''
                    } ${dropTargetId === child.id ? 'ring-2 ring-[#002B49] bg-blue-50/60' : ''}`}
                  >
                    <div className="flex items-center gap-2 text-sm text-slate-600 min-w-0">
                      <span
                        className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 shrink-0"
                        title="Seret untuk memindahkan submenu"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      <DynamicIcon name={child.icon} className="w-4 h-4 shrink-0" />
                      <span className="truncate">{child.name}</span>
                      <span className="text-xs text-slate-400 truncate">
                        {child.url} {child.permissionKey && `• ${child.permissionKey}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => openEdit(child)} className="p-1.5 rounded-lg hover:bg-white text-slate-500">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(child)}
                        className="p-1.5 rounded-lg hover:bg-white text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Create / Edit Modal */}
      {mounted && modalOpen && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="card w-full max-w-lg p-6 relative max-h-[90vh] overflow-y-auto">
            <button onClick={() => setModalOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-semibold text-slate-800 mb-4">{editing ? 'Edit Menu' : 'Tambah Menu'}</h2>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Nama Menu</label>
                <input {...register('name')} className="input" placeholder="cth. Data Mahasiswa" />
                {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Icon</label>
                <div className="grid grid-cols-10 gap-1.5 max-h-28 overflow-y-auto p-1 border border-slate-100 rounded-xl">
                  {COMMON_ICONS.map((iconName) => {
                    const Icon = (Icons as any)[iconName]
                    return (
                      <label
                        key={iconName}
                        className={`flex items-center justify-center p-2 rounded-lg cursor-pointer border ${
                          selectedIcon === iconName ? 'border-primary bg-primary/10 text-primary' : 'border-transparent text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        <input type="radio" value={iconName} {...register('icon')} className="hidden" />
                        <Icon className="w-4 h-4" />
                      </label>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">URL (kosongkan jika grup menu)</label>
                <input {...register('url')} className="input" placeholder="/mahasiswa" />
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Permission Key</label>
                <input {...register('permissionKey')} className="input" placeholder="cth. mahasiswa.view" />
                <p className="text-xs text-slate-400 mt-1">
                  Format: <span className="font-mono">module.action</span>. Menu hanya muncul untuk role yang memiliki
                  permission ini.
                </p>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Urutan</label>
                <input type="number" {...register('sort')} className="input" placeholder="0" />
              </div>

              {error && <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</div>}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Batal
                </button>
                <button type="submit" disabled={isSubmitting} className="btn-primary">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Confirm */}
      {mounted && deleteTarget && createPortal(
        <div className="fixed inset-0 w-screen h-screen min-h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 overflow-y-auto">
          <div className="card w-full max-w-sm p-6">
            <h2 className="text-lg font-semibold text-slate-800 mb-2">Hapus Menu?</h2>
            <p className="text-sm text-slate-500 mb-5">
              Menu <span className="font-medium">{deleteTarget.name}</span> akan dihapus. Submenu harus dihapus terlebih
              dahulu jika menu ini memiliki anak.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="btn-secondary">
                Batal
              </button>
              <button onClick={confirmDelete} className="bg-red-500 text-white rounded-xl px-4 py-2 font-medium hover:bg-red-600">
                Hapus
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      {mounted && toast && createPortal(
        <div className="fixed bottom-5 right-5 z-[120]">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border text-xs font-semibold ${
              toast.type === 'success'
                ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
                : 'bg-rose-950 text-rose-50 border-rose-800'
            }`}
          >
            {toast.message}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import * as Icons from 'lucide-react'
import { ChevronDown, X } from 'lucide-react'
import { FhisipLogo } from '../ui/fhisip-logo'

type MenuItem = {
  id: string
  name: string
  icon: string | null
  url: string | null
  children?: MenuItem[]
}

function DynamicIcon({ name, className }: { name: string | null; className?: string }) {
  const Icon = (name && (Icons as any)[name]) || Icons.Circle
  return <Icon className={className} />
}

export default function Sidebar({
  menus,
  mobileOpen = false,
  onMobileClose,
}: {
  menus: MenuItem[]
  mobileOpen?: boolean
  onMobileClose?: () => void
}) {
  const pathname = usePathname()
  const [openId, setOpenId] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    setOpenId(undefined)
  }, [pathname])

  const toggle = (id: string, currentlyExpanded: boolean) => {
    setOpenId(currentlyExpanded ? null : id)
  }

  const isUrlActive = (url?: string | null) => {
    if (!url || url === '#') return false
    if (url === '/') return pathname === '/'
    return pathname === url || pathname.startsWith(`${url}/`)
  }

  const content = (
    <aside className="w-72 h-full bg-[#002B49] text-slate-100 flex flex-col shadow-2xl relative z-30">
      {/* Brand Header */}
      <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-b from-black/20 to-transparent">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FhisipLogo className="w-8 h-8" variant="gold" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-white tracking-wide text-base">FHISIP UT</span>
              </div>
              <p className="text-[11px] text-slate-300 font-medium line-clamp-1">Fakultas Hukum, Sosial & Politik</p>
            </div>
          </div>
          {onMobileClose && (
            <button onClick={onMobileClose} className="lg:hidden p-1.5 rounded-xl hover:bg-white/10 text-slate-300">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto no-scrollbar py-3 px-3 space-y-1">
        <div className="px-3 pb-1 text-[10px] font-bold text-amber-400/80 uppercase tracking-widest">Navigasi Utama</div>

        {menus.map((menu) => {
          const hasChildren = menu.children && menu.children.length > 0
          const isActive = isUrlActive(menu.url)
          const isParentActive = hasChildren && menu.children!.some((c) => isUrlActive(c.url))

          if (!hasChildren) {
            return (
              <Link
                key={menu.id}
                href={menu.url || '#'}
                onClick={onMobileClose}
                className={`flex items-center gap-3.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-bold'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <DynamicIcon name={menu.icon} className={`w-4 h-4 shrink-0 ${isActive ? 'text-slate-950' : 'text-amber-400'}`} />
                <span>{menu.name}</span>
              </Link>
            )
          }

          const expanded = openId === undefined ? Boolean(isParentActive) : openId === menu.id

          return (
            <div key={menu.id}>
              {menu.url ? (
                <div
                  className={`w-full flex items-center justify-between rounded-xl text-sm font-semibold transition-all duration-150 ${
                    isParentActive
                      ? 'bg-white/10 text-white font-bold border-l-4 border-amber-400 pl-2.5 pr-2'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white pl-3.5 pr-2'
                  }`}
                >
                  <Link
                    href={menu.url}
                    onClick={() => {
                      setOpenId(menu.id)
                      onMobileClose?.()
                    }}
                    className="flex-1 flex items-center gap-3.5 py-2 min-w-0"
                  >
                    <DynamicIcon name={menu.icon} className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">{menu.name}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggle(menu.id, expanded)}
                    aria-label={`Toggle submenu ${menu.name}`}
                    className="p-1.5 rounded-lg hover:bg-white/10 transition shrink-0"
                  >
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${expanded ? 'rotate-180 text-amber-400' : ''}`} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => toggle(menu.id, expanded)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all duration-150 ${
                    isParentActive
                      ? 'bg-white/10 text-white font-bold border-l-4 border-amber-400 pl-2.5'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3.5">
                    <DynamicIcon name={menu.icon} className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{menu.name}</span>
                  </span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${expanded ? 'rotate-180 text-amber-400' : ''}`} />
                </button>
              )}
              {expanded && (
                <div className="ml-5 mt-1 space-y-0.5 border-l border-amber-400/30 pl-3">
                  {menu.children!.map((child) => {
                    const isChildActive = isUrlActive(child.url)
                    return (
                      <Link
                        key={child.id}
                        href={child.url || '#'}
                        onClick={onMobileClose}
                        className={`block px-3 py-1.5 rounded-lg text-xs transition-all duration-150 ${
                          isChildActive
                            ? 'text-amber-300 font-bold bg-white/10 shadow-sm'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {child.name}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className="py-2.5 px-4 border-t border-white/10 bg-black/20 text-center">
        <p className="text-[11px] font-medium text-slate-300 leading-tight">Universitas Terbuka</p>
        <p className="text-[10px] text-slate-400 mt-0.5 leading-tight">PTTJJ - Pendidikan Jarak Jauh</p>
      </div>
    </aside>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <div className="hidden lg:block shrink-0 sticky top-0 h-screen">{content}</div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onMobileClose} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  )
}

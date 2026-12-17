import React from 'react'

interface PageBannerProps {
  title: string
  description: string
  actions?: React.ReactNode
}

export function PageBanner({ title, description, actions }: PageBannerProps) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#001D33] via-[#002B49] to-[#005691] text-white p-6 sm:p-8 shadow-xl border border-white/10">
      {/* Background Decorative UT Logo Image */}
      <div className="absolute right-8 top-1/2 -translate-y-1/2 opacity-30 pointer-events-none hidden md:block w-48 h-48">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/ut-banner-bg.png"
          alt=""
          className="w-full h-full object-contain filter brightness-150"
        />
      </div>
      <div className="absolute -left-12 -bottom-12 w-48 h-48 bg-amber-400/20 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-3 max-w-3xl">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
            {title}
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed">{description}</p>
        </div>
        {actions && <div className="flex items-center gap-3 shrink-0">{actions}</div>}
      </div>
    </div>
  )
}

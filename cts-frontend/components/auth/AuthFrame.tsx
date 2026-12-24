'use client'

import type { ReactNode } from 'react'
import BrandMark from '@/components/layout/BrandMark'
import { Pin, TruckTop } from '@/components/ui/Vehicles'
import ThemeToggle from '@/components/theme/ThemeToggle'

// Sign-in and sign-up: the delivery routes on one side, the form on the other (above it on a phone).
const Y = [90, 200, 310, 420, 530, 640, 750]
const path = (i: number) => `M-40 ${Y[i]}H${150 + (i % 3) * 60}C${430} ${Y[i]} 420 420 640 ${420 + (i - 3) * 13}H860`

function RailArt() {
  return (
    <svg className="rail-art" viewBox="0 0 800 840" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {Y.map((_, i) => <path key={i} d={path(i)} pathLength={1} style={{ stroke: `var(--cr-l${i})`, ['--i' as string]: i }} />)}
      {Y.map((_, i) => <path key={i} d={path(i)} className="lane" />)}
      {Y.map((y, i) => <g key={i} transform={`translate(${44 + (i % 3) * 50} ${y - 50})`}><g className="st" style={{ color: `var(--cr-l${i})`, ['--i' as string]: i }}><Pin style={{ width: 34, height: 45 }} /></g></g>)}
      {Y.map((_, i) => <g key={i} className="dot" style={{ offsetPath: `path('${path(i)}')`, ['--i' as string]: i }}><g transform="rotate(-90) scale(1.15) translate(-11 -17)"><TruckTop /></g></g>)}
      <rect x={636} y={352} width={34} height={136} rx={17} style={{ fill: 'var(--cr-map)', stroke: 'var(--ink)', strokeWidth: 9 }} />
    </svg>
  )
}

export default function AuthFrame({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-paper text-ink lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="h-36 overflow-hidden bg-[var(--cr-map)] lg:h-auto"><RailArt /></div>
      <div className="relative flex items-start justify-center px-4 py-8 sm:px-8 lg:items-center">
        <div className="absolute right-4 top-4"><ThemeToggle /></div>
        <div className="cr-enter w-full max-w-sm">
          <div className="mb-6">
            <p className="flex items-center gap-2.5"><BrandMark size={34} /><span className="display text-[22px]">CTS Report</span></p>
            <h1 className="mt-6 text-[32px] leading-tight">{title}</h1>
            <p className="mt-1 text-[14px] text-muted">{note}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

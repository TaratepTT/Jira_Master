'use client'

import type { ReactNode } from 'react'
import BrandMark from '@/components/layout/BrandMark'
import ThemeToggle from '@/components/theme/ThemeToggle'

// Sign-in and sign-up: driving up to the gantry on one side, the form on the other (below it on a phone).
const VX = 400, VY = 470 // where the road meets the sky
const STEP = 1.6 // each lane dash is this much closer than the one before; the loop zooms by exactly one step
const dash = (x: number, n: number) => {
  const a = 6 * STEP ** n, b = a * 1.28, p = (t: number, w: number) => `${VX + (x + w) * t} ${VY + 100 * t}`
  return `M${p(a / 100, -5)}L${p(a / 100, 5)}L${p(b / 100, 5)}L${p(b / 100, -5)}Z`
}

function Gantry() {
  const signs = [
    { x: 74, w: 200, fill: '#0b4f9e', big: 'รับเรื่อง', small: 'L1' },
    { x: 288, w: 200, fill: '#0b4f9e', big: 'ส่งต่อ', small: 'L2  L3' },
    { x: 502, w: 224, fill: '#0a6b3f', big: 'ปิดงาน', small: 'Closed' },
  ]
  return (
    <svg className="gantry" viewBox="0 0 800 840" preserveAspectRatio="xMidYMin slice" aria-hidden>
      <rect width="800" height="840" fill="var(--sky)" />
      <path d="M-400 470V420H-260V380H-80V430H40V400L110 372L180 400V430H290V445H520V410H640V385H760V425H860V390H1010V440H1200V470Z" fill="var(--far)" />
      <rect x="-400" y="468" width="1600" height="400" fill="var(--near)" />
      <path d={`M${VX - 10} ${VY}H${VX + 10}L1160 840H-360Z`} fill="var(--road)" />
      <path d={`M${VX - 9} ${VY}L-330 840H-300L${VX - 8} ${VY}ZM${VX + 9} ${VY}L1130 840H1100L${VX + 8} ${VY}Z`} fill="#ffd02b" />
      <g className="g-zoom" style={{ transformOrigin: `${VX}px ${VY}px` }}>
        {[-62, 62].map(x => [-1, 0, 1, 2, 3, 4, 5, 6, 7].map(n => <path key={`${x}${n}`} d={dash(x, n)} fill="#fff" />))}
      </g>
      {/* gantry */}
      <path d="M46 500V92M754 500V92" stroke="#7b838b" strokeWidth="13" /><path d="M40 98H760M40 128H760" stroke="#7b838b" strokeWidth="7" />
      <path d={`M46 128${Array.from({ length: 18 }, (_, i) => `L${66 + i * 40} ${i % 2 ? 128 : 98}`).join('')}`} stroke="#7b838b" strokeWidth="4" fill="none" />
      {signs.map((s, i) => (
        <g key={s.big} className="hung" style={{ ['--i' as string]: i }}>
          <rect x={s.x} y={78} width={s.w} height={150} rx={12} fill={s.fill} /><rect x={s.x + 6} y={84} width={s.w - 12} height={138} rx={8} fill="none" stroke="#fff" strokeWidth={3.5} />
          <text x={s.x + s.w / 2} y={134} textAnchor="middle" fill="#fff" fontSize={35} fontWeight={700} style={{ fontFamily: 'var(--font-display)' }}>{s.big}</text>
          <text x={s.x + s.w / 2} y={165} textAnchor="middle" fill="#fff" fontSize={21} fontWeight={700} style={{ fontFamily: 'var(--font-display)', whiteSpace: 'pre' }}>{s.small}</text>
          <path transform={`translate(${s.x + s.w / 2} 174)`} d="M-5 0H5V18H15L0 38L-15 18H-5Z" fill="#fff" />
        </g>
      ))}
      {/* the truck ahead */}
      <g className="rear">
        <rect x="337" y="505" width="126" height="132" rx="4" fill="#fff" stroke="#16181b" strokeWidth="4" /><path d="M400 507V612" stroke="#16181b" strokeWidth="3" />
        <path d="M392 545V575M408 545V575" stroke="#16181b" strokeWidth="4" /><rect x="337" y="612" width="126" height="25" fill="#ffd02b" stroke="#16181b" strokeWidth="4" />
        <path d="M341 616l14 17M361 616l14 17M381 616l14 17M401 616l14 17M421 616l14 17M441 616l14 17" stroke="#b91c1c" strokeWidth="7" />
        <rect x="341" y="640" width="118" height="12" fill="#16181b" /><rect x="345" y="652" width="24" height="24" rx="4" fill="#16181b" /><rect x="431" y="652" width="24" height="24" rx="4" fill="#16181b" />
        <rect x="343" y="596" width="13" height="10" fill="#b91c1c" /><rect x="444" y="596" width="13" height="10" fill="#b91c1c" />
      </g>
    </svg>
  )
}

export default function AuthFrame({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-paper text-ink lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="h-44 overflow-hidden lg:h-auto"><Gantry /></div>
      <main className="relative flex items-start justify-center bg-surface px-4 py-8 sm:px-8 lg:items-center">
        <div className="absolute right-4 top-4"><ThemeToggle /></div>
        <div className="w-full max-w-sm">
          <p className="flex items-center gap-2.5"><BrandMark size={34} /><span className="display text-[20px]">CTS Report</span></p>
          <h1 className="mt-8 text-[32px] leading-tight">{title}</h1>
          <p className="mb-6 mt-1 text-[14px] text-muted">{note}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

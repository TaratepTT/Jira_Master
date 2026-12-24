'use client'

import { useState } from 'react'
import { pct } from './utils'

// Share of a whole, for a field with a handful of values. The centre names the biggest one;
// pointing at a slice or its row shows that one instead. Rows can act as filters.
const R = 58, W = 24, C = 2 * Math.PI * R
const SLOTS = 6 // colours --cat-0..5 are checked for colour-blind readers in this order; more values fold into "อื่นๆ"

interface Slice { key: string; label: string; n: number; color: string; rest?: boolean }

export default function DonutCard({ title, rows, total, onPick, active = [], colorOf, emptyText = 'ไม่มีข้อมูล' }: {
  title: string
  rows: Array<[string, number]>
  total: number
  onPick?: (value: string) => void
  active?: string[]
  /** fixed colour of a value, e.g. a status; default: by rank in this report */
  colorOf?: (label: string) => string
  emptyText?: string
}) {
  const [hot, setHot] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const head = rows.length > SLOTS ? rows.slice(0, SLOTS - 1) : rows
  const tail = rows.slice(head.length), tailN = tail.reduce((s, [, n]) => s + n, 0)
  const slices: Slice[] = head.map(([label, n], i) => ({ key: label, label, n, color: colorOf?.(label) ?? `var(--cat-${i})` }))
  if (tail.length) slices.push({ key: '__rest', label: `อื่นๆ ${tail.length} ค่า`, n: tailN, color: 'var(--cat-rest)', rest: true })
  const sum = slices.reduce((s, x) => s + x.n, 0) || 1
  const shown = slices.find(s => s.key === hot) ?? slices[0]
  let at = 0

  const line = (s: Slice) => {
    const on = active.includes(s.label), dim = hot !== null && hot !== s.key
    const body = (
      <>
        <span className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: s.color }} aria-hidden />
        <span className={`min-w-0 flex-1 truncate text-left ${on ? 'font-semibold text-accent' : 'text-ink'}`} title={s.label}>{s.label}</span>
        <span className="shrink-0 font-semibold text-ink num">{s.n}</span>
        <span className="w-9 shrink-0 text-right text-muted num">{pct(s.n, total)}%</span>
      </>
    )
    const cls = `-mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2.5 rounded px-1.5 py-[5px] text-[13px] transition-[background,opacity] ${on ? 'bg-accent-soft' : ''} ${dim ? 'opacity-50' : ''}`
    const point = { onMouseEnter: () => setHot(s.key), onMouseLeave: () => setHot(null) }
    return (
      <li key={s.key}>
        {onPick && !s.rest
          ? <button type="button" onClick={() => onPick(s.label)} aria-pressed={on} onFocus={() => setHot(s.key)} onBlur={() => setHot(null)} {...point} title={on ? 'คลิกอีกครั้งเพื่อเอาตัวกรองออก' : `กรองตาราง: ${s.label}`} className={`${cls} hover:bg-sunken`}>{body}</button>
          : <div className={cls} {...point}>{body}</div>}
      </li>
    )
  }

  return (
    <div className="min-w-0">
      <h3 className="display mb-3 text-[16px] text-ink">{title}</h3>
      {!rows.length ? <p className="py-3 text-[13px] text-faint">{emptyText}</p> : (
        <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
          <div className="relative mx-auto w-[168px] shrink-0">
            <svg viewBox="0 0 160 160" className="block w-full -rotate-90" role="img" aria-label={`${title}: ${slices.map(s => `${s.label} ${pct(s.n, total)}%`).join(', ')}`}>
              <circle cx="80" cy="80" r={R} fill="none" stroke="var(--sunken)" strokeWidth={W} />
              {slices.map((s, i) => {
                const len = (s.n / sum) * C, gap = slices.length > 1 ? 2 : 0, from = at
                at += len
                return (
                  <circle key={s.key} cx="80" cy="80" r={R} fill="none" stroke={s.color} strokeWidth={hot === s.key ? W + 6 : W} opacity={hot !== null && hot !== s.key ? 0.35 : 1}
                    strokeDasharray={`${Math.max(1.5, len - gap)} ${C}`} strokeDashoffset={-from}
                    className={`donut-slice ${onPick && !s.rest ? 'cursor-pointer' : ''}`} style={{ ['--len' as string]: C, animationDelay: `${0.15 + i * 0.09}s` }}
                    onMouseEnter={() => setHot(s.key)} onMouseLeave={() => setHot(null)} onClick={onPick && !s.rest ? () => onPick(s.label) : undefined} />
                )
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-[24%] text-center" aria-hidden>
              <span className="display text-[30px] leading-none text-ink num">{pct(shown.n, total)}%</span>
              <span className="mt-1 line-clamp-2 text-[12px] leading-tight text-muted">{shown.label}</span>
            </div>
          </div>
          <div className="min-w-[200px] flex-1"><ul>{slices.filter(s => !(all && s.rest)).map(line)}
            {all && tail.map(([label, n]) => line({ key: label, label, n, color: 'var(--cat-rest)' }))}
          </ul>
          {tail.length > 0 && <button type="button" onClick={() => setAll(a => !a)} className="btn-quiet -ml-2 mt-1">{all ? 'แสดงน้อยลง' : `แสดงทั้งหมด ${rows.length}`}</button>}</div>
        </div>
      )}
    </div>
  )
}

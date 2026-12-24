'use client'

import { useState } from 'react'
import { pct } from './utils'

// Who has the most, for a field with many values: ranked bars from one baseline, one colour, the number at the tip.
export default function RankBars({ title, rows, total, onPick, active = [], limit = 8, emptyText = 'ไม่มีข้อมูล' }: {
  title: string
  rows: Array<[string, number]>
  total: number
  onPick?: (value: string) => void
  active?: string[]
  limit?: number
  emptyText?: string
}) {
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, limit)
  const max = rows.reduce((m, [, n]) => Math.max(m, n), 0) || 1
  const top3 = pct(rows.slice(0, 3).reduce((s, [, n]) => s + n, 0), total)
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="display text-[16px] text-ink">{title}</h3>
        {rows.length > 3 && <p className="text-[12.5px] text-muted num">3 อันดับแรกรวม {top3}%</p>}
      </div>
      {!rows.length ? <p className="py-3 text-[13px] text-faint">{emptyText}</p> : (
        <ol>
          {shown.map(([label, n], i) => {
            const on = active.includes(label)
            const body = (
              <>
                <span className={`w-[38%] max-w-[190px] shrink-0 truncate text-left ${on ? 'font-semibold text-accent' : 'text-ink'}`} title={label}>{label}</span>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {/* the bar may use at most the space left of its own number */}
                  <span className="bar-grow block h-[18px] shrink-0 rounded-r-[4px] bg-chart-a transition-[filter] group-hover:brightness-110" style={{ width: `calc((100% - 82px) * ${n / max})`, minWidth: 3, animationDelay: `${0.1 + Math.min(i, 10) * 0.05}s` }} />
                  <span className="shrink-0 whitespace-nowrap font-semibold text-ink num">{n}<span className="ml-2.5 font-normal text-muted">{pct(n, total)}%</span></span>
                </span>
              </>
            )
            const cls = `group -mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-3 rounded px-1.5 py-[5px] text-[13px] transition-colors ${on ? 'bg-accent-soft' : ''}`
            return (
              <li key={label}>
                {onPick
                  ? <button type="button" onClick={() => onPick(label)} aria-pressed={on} title={on ? 'คลิกอีกครั้งเพื่อเอาตัวกรองออก' : `กรองตาราง: ${label}`} className={`${cls} hover:bg-sunken`}>{body}</button>
                  : <div className={cls}>{body}</div>}
              </li>
            )
          })}
        </ol>
      )}
      {rows.length > limit && <button type="button" onClick={() => setAll(a => !a)} className="btn-quiet -ml-2 mt-1">{all ? 'แสดงน้อยลง' : `แสดงทั้งหมด ${rows.length}`}</button>}
    </div>
  )
}

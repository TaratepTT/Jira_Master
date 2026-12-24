'use client'

import Roll from '@/components/ui/Roll'
import { Truck } from '@/components/ui/Vehicles'
import type { TicketDetail } from './types'

// Where every ticket of the report is now: one road sign per stage, standing along the road to "closed".
// Sign colours keep their road meaning: blue = on the way, amber = waiting, red = stop (L3), green = through.
// Stages come from the Jira statuses in this report; empty ones are left out, except the two ends.
interface Stage { id: string; label: string; sign: string; ink?: string; is: (s: string) => boolean }
const has = (...w: string[]) => (s: string) => w.some(x => s.includes(x))
const GONE = has('cancel', 'reject')
// first match wins; `ORDER` below is the order on the road
const STAGES: Stage[] = [
  { id: 'closed', label: 'ปิดแล้ว', sign: 'var(--sign-green)', is: has('closed', 'done') },
  { id: 'closing', label: 'แก้แล้ว รอปิด', sign: 'var(--sign-green)', is: has('resolved', 'closing') },
  { id: 'l2', label: 'L2', sign: 'var(--sign-brown)', is: has('l2') },
  { id: 'l3', label: 'L3', sign: 'var(--sign-red)', is: has('l3', 'investigat') },
  { id: 'wait', label: 'รอข้อมูล', sign: 'var(--sign-amber)', ink: '#16181b', is: has('wait', 'pending', 'hold') },
  { id: 'open', label: 'รับเรื่อง', sign: 'var(--sign-blue)', is: has('open', 'new', 'to do', 'todo', 'backlog', 'created') },
  { id: 'work', label: 'กำลังทำ', sign: 'var(--sign-blue)', is: () => true },
]
const ORDER = ['open', 'work', 'wait', 'l2', 'l3', 'closing', 'closed']

export default function TicketLine({ tickets, onPick }: { tickets: TicketDetail[]; onPick: (statuses: string[]) => void }) {
  const at = new Map<string, Map<string, number>>()
  let gone = 0
  for (const t of tickets) {
    const s = (t.status ?? '').toLowerCase()
    if (GONE(s)) { gone++; continue }
    const id = (STAGES.find(x => x.is(s)) as Stage).id
    const m = at.get(id) ?? new Map<string, number>()
    m.set(t.status, (m.get(t.status) ?? 0) + 1); at.set(id, m)
  }
  const stops = ORDER.map(id => {
    const st = STAGES.find(x => x.id === id) as Stage, names = [...(at.get(id)?.entries() ?? [])].sort((a, b) => b[1] - a[1])
    return { ...st, names, n: names.reduce((x, [, c]) => x + c, 0) }
  }).filter(s => s.n > 0 || s.id === 'open' || s.id === 'closed')

  return (
    <section className="tl" aria-labelledby="ticket-line-title">
      <h2 id="ticket-line-title" className="sr-only">ticket อยู่ตรงไหนแล้ว</h2>
      <div className="tl-track">
        {stops.map((s, i) => (
          <button key={s.id} type="button" className="tl-stop" disabled={!s.n} onClick={() => onPick(s.names.map(([k]) => k))}
            style={{ ['--s' as string]: s.n ? s.sign : 'var(--sign-off)', ['--si' as string]: s.n ? s.ink ?? '#ffffff' : 'var(--muted)', ['--i' as string]: i }}
            title={s.n ? `ดู ticket: ${s.names.map(([k, c]) => `${k} ${c}`).join(', ')}` : undefined}>
            <span className="sign">
              <span className="sign-in">
                <Roll value={s.n} className="tl-n" />
                <span className="min-w-0">
                  <span className="tl-label block">{s.names.length === 1 ? s.names[0][0] : s.label}</span>
                  {s.names.length > 1 && <span className="block text-[13px] leading-snug">{s.names.slice(0, 3).map(([k, c]) => `${k} ${c}`).join(', ')}{s.names.length > 3 ? ` +${s.names.length - 3}` : ''}</span>}
                </span>
              </span>
            </span>
            <span className="tl-post" aria-hidden><i /><i /></span>
          </button>
        ))}
      </div>
      <div className="tl-road overflow-x-clip" aria-hidden><Truck className="tl-truck" /></div>
      {gone > 0 && <p className="mt-2 text-[13px] text-muted num">ยกเลิก {gone} ใบ ไม่นับบนป้าย</p>}
    </section>
  )
}

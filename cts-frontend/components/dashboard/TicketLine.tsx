'use client'

import Roll from '@/components/ui/Roll'
import { Pin, Truck } from '@/components/ui/Vehicles'
import type { TicketDetail } from './types'

// The report as one road, from "received" to "closed": how many tickets stand at each stop right now.
// Stops come from the Jira statuses in this report; empty stops are left out, except the two ends.
interface Stage { id: string; label: string; color: string; is: (s: string) => boolean }
const has = (...w: string[]) => (s: string) => w.some(x => s.includes(x))
const GONE = has('cancel', 'reject')
// first match wins; `order` below is the order on the road
const STAGES: Stage[] = [
  { id: 'closed', label: 'ปิดแล้ว', color: 'var(--ok)', is: has('closed', 'done') },
  { id: 'closing', label: 'แก้แล้ว รอปิด', color: 'var(--cr-l1)', is: has('resolved', 'closing') },
  { id: 'l2', label: 'L2', color: 'var(--cr-l2)', is: has('l2') },
  { id: 'l3', label: 'L3', color: 'var(--danger)', is: has('l3', 'investigat') },
  { id: 'wait', label: 'รอข้อมูล', color: 'var(--attention)', is: has('wait', 'pending', 'hold') },
  { id: 'open', label: 'รับเรื่อง', color: 'var(--muted)', is: has('open', 'new', 'to do', 'todo', 'backlog', 'created') },
  { id: 'work', label: 'กำลังทำ', color: 'var(--cr-l4)', is: () => true },
]
/** The same colour a status has on the road, for other charts */
export const stageColor = (status: string) => { const s = status.toLowerCase(); return GONE(s) ? 'var(--cat-rest)' : (STAGES.find(x => x.is(s)) as Stage).color }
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
  const max = Math.max(1, ...stops.map(s => s.n)), half = 50 / stops.length

  return (
    <section className="tl panel panel-pad" aria-labelledby="ticket-line-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="ticket-line-title" className="section-title">ticket อยู่ตรงไหนแล้ว</h2>
        <p className="section-note">กดหมุดเพื่อดู ticket ที่อยู่ตรงนั้น{gone > 0 && <span className="num"> (ยกเลิก {gone} ใบ ไม่อยู่บนเส้นทาง)</span>}</p>
      </div>
      <div className="tl-track">
        {stops.map((s, i) => {
          const d = Math.round(22 + 18 * Math.sqrt(s.n / max))
          return (
            <button key={s.id} type="button" className="tl-stop" disabled={!s.n} onClick={() => onPick(s.names.map(([k]) => k))}
              style={{ ['--c' as string]: s.color, ['--i' as string]: i }} title={s.names.map(([k, c]) => `${k}: ${c}`).join(', ')}>
              <Roll value={s.n} className="tl-n" />
              <span className="tl-hub" aria-hidden><Pin style={{ width: d }} /></span>
              <span className="tl-seg" aria-hidden />
              <span className="tl-text">
                <span className="tl-label block">{s.names.length === 1 ? s.names[0][0] : s.label}</span>
                {s.names.length > 1 && <span className="block text-[12px] leading-snug text-muted">{s.names.slice(0, 3).map(([k]) => k).join(', ')}{s.names.length > 3 ? ` +${s.names.length - 3}` : ''}</span>}
              </span>
            </button>
          )
        })}
        <Truck className="tl-truck" style={{ ['--from' as string]: `${half}%`, ['--to' as string]: `${100 - half}%` }} />
      </div>
    </section>
  )
}

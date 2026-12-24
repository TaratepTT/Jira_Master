'use client'

import { motion, useSpring, useTransform } from 'motion/react'
import { useEffect } from 'react'
import { Bike } from '@/components/ui/Vehicles'
import type { Item } from './types'

export type RailMode = 'run' | 'stop' | 'pause' | 'end' | 'mixed'

// How far the batch is: moves only when VMP has answered an item (plus a nudge while one is on its way).
export default function ProgressRail({ items, mode, etaSec, onStop }: { items: Item[]; mode: RailMode; etaSec: number | null; onStop: () => void }) {
  const total = items.length || 1
  const handled = items.filter(i => i.state === 'ok' || i.state === 'fail' || i.state === 'unknown').length
  const bad = items.filter(i => i.state === 'fail' || i.state === 'unknown').length
  const now = items.find(i => i.state === 'sending')
  const pct = Math.floor((handled / total) * 100)
  const target = Math.min(100, ((handled + (now ? 0.6 : 0)) / total) * 100)
  const pos = useSpring(0, { stiffness: 120, damping: 24 })
  useEffect(() => { pos.set(target) }, [target, pos])
  const width = useTransform(pos, v => `${Math.max(0, Math.min(100, v))}%`)

  const head = mode === 'end' ? `ส่งสำเร็จครบ ${total} รายการ`
    : mode === 'mixed' ? `ส่งครบ ${total} รายการ ไม่สำเร็จ ${bad}`
    : mode === 'run' ? `ส่งแล้ว ${handled} จาก ${total} รายการ` : `หยุดไว้ ส่งแล้ว ${handled} จาก ${total} รายการ`
  const sub = now ? `กำลังส่ง ${now.refId} ${now.course.title}`
    : mode === 'end' ? 'บันทึกในประวัติการใช้งานทุกรายการแล้ว' : mode === 'mixed' ? 'ขีดสีแดงบนเส้นคือรายการที่ไม่สำเร็จ กด "ส่งใหม่" ในรายชื่อ' : mode === 'run' ? 'กำลังไปรายการถัดไป' : 'รายการที่สำเร็จแล้วจะไม่ถูกส่งซ้ำ'

  return (
    <motion.section className={`cr-prog ${mode}`} aria-label="ความคืบหน้า" initial={{ y: 46, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 46, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }}>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="cr-d text-[18px] num" data-testid="lms-progress">{head}</div>
          <div className="cr-mut break-words text-[13px]">{sub}{mode === 'run' && etaSec !== null && <span className="num"> เหลือประมาณ {etaSec >= 90 ? `${Math.round(etaSec / 60)} นาที` : `${Math.max(1, etaSec)} วินาที`}</span>}</div>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          {mode === 'run' && <button type="button" className="cr-btn" onClick={onStop}>หยุด</button>}
          <div className="cr-d cr-pct" aria-hidden>{pct}%</div>
        </div>
      </div>
      <div className="cr-pline" role="progressbar" aria-label="ส่งแล้ว" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <motion.div className="cr-pfill" style={{ width }} />
        {items.map((i, k) => (i.state === 'fail' || i.state === 'unknown' ? <span key={i.id} className="cr-pbad" style={{ left: `${((k + 0.6) / total) * 100}%` }} /> : null))}
        <motion.div className="cr-pcar" style={{ left: width }} aria-hidden><Bike idle={mode !== 'run'} /></motion.div>
      </div>
    </motion.section>
  )
}

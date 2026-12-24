'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bike, Pin } from '@/components/ui/Vehicles'
import type { LmsBu } from '@/lib/api'
import { lineColor, type Item, type Row } from './types'

// The map: one road per BU, one pin per course, one motorbike per rider, all ending at VMP.
// Every position comes from the real state of the items; nothing here is on a timer.

const ROW_H = 90
const CONN_W = 104
const MID = 30 // centre of the road inside a row
const MAX_QUEUE = 5 // cars drawn at the start of a line; the rest are counted
const spring = { type: 'spring', stiffness: 210, damping: 26 } as const

const stopX = (n: number, k: number) => (n === 1 ? 52 : n === 2 ? [27, 77][k] : 18 + (66 * k) / (n - 1))

function Digits({ value }: { value: number }) {
  return (
    <div className="cr-odo cr-d" role="img" aria-label={`สำเร็จ ${value} รายการ`}>
      {String(value).padStart(2, '0').split('').map((d, i, a) => (
        <span key={a.length - i} aria-hidden><motion.span initial={false} animate={{ y: Number(d) * -64 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}>{'0\n1\n2\n3\n4\n5\n6\n7\n8\n9'}</motion.span></span>
      ))}
    </div>
  )
}

export default function TrackMap({ bus, rows, items, halted, finished }: { bus: LmsBu[]; rows: Row[]; items: Item[]; halted: boolean; finished: boolean }) {
  const byRow = new Map<number, Item[]>()
  for (const i of items) byRow.set(i.rowId, [...(byRow.get(i.rowId) ?? []), i])
  const H = bus.length * ROW_H
  const mid = MID + Math.floor((bus.length - 1) / 2) * ROW_H
  const path = (i: number) => { const y = MID + i * ROW_H; return y === mid ? `M0 ${y}H${CONN_W}` : `M0 ${y}C62 ${y} 40 ${mid} ${CONN_W} ${mid}` }

  // a light runs down the connector each time a rider finishes the line
  const arrived = [...byRow].filter(([, l]) => l.every(i => i.state === 'ok')).map(([id, l]) => ({ id, line: bus.findIndex(b => b.bu === l[0].bu) }))
  const seen = useRef(new Set<number>())
  const [dots, setDots] = useState<Array<{ id: number; line: number }>>([])
  useEffect(() => {
    const fresh = arrived.filter(a => !seen.current.has(a.id))
    if (!arrived.length) seen.current.clear()
    if (!fresh.length) return
    fresh.forEach(a => seen.current.add(a.id))
    setDots(d => [...d, ...fresh].slice(-12))
  }, [arrived.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const ok = items.filter(i => i.state === 'ok').length
  const bad = items.filter(i => i.state === 'fail').length
  const unknown = items.filter(i => i.state === 'unknown').length

  return (
    <div className={`cr-field${halted ? ' halt' : ''}`}>
      <div>
        {bus.map((b, li) => {
          const color = lineColor(li), n = b.courses.length
          const mine = rows.filter(r => r.bu === b.bu && byRow.has(r.id))
          let queue = 0, far = 0
          const cars = mine.flatMap(r => {
            const l = byRow.get(r.id) as Item[]
            const st = (i: Item) => b.courses.findIndex(c => c.id === i.course.id && c.code === i.course.code)
            if (l.every(i => i.state === 'ok')) { far = 100; return [] } // leaves the map: see exit below
            const now = l.find(i => i.state === 'sending')
            const last = [...l].reverse().find(i => i.state !== 'wait')
            const at = now ?? last
            const wrong = l.find(i => i.state === 'fail' || i.state === 'unknown')
            const x = at ? stopX(n, st(at)) : 0
            far = Math.max(far, x)
            const q = at ? 0 : queue++
            if (!at && q >= MAX_QUEUE) return []
            return [{ id: r.id, ref: r.refId, x, dx: at ? 0 : -18 - q * 14, q, fill: wrong ? (wrong.state === 'fail' ? 'var(--danger)' : 'var(--attention)') : color, tag: !!now || !!wrong, now: !!now }]
          })
          return (
            <div key={b.bu} className={`cr-line${items.length && !mine.length ? ' off' : ''}`}>
              <div className="cr-name">
                <div className="cr-d" style={{ color }}>{b.bu}</div>
                <div className="cr-mut num">{mine.length ? `${mine.length} คน${queue > MAX_QUEUE ? ` รอ ${queue}` : ''}` : items.length ? 'ไม่มีในรายชื่อ' : `${n} หลักสูตร`}</div>
              </div>
              <div />
              <div className="cr-rail">
                <motion.div className="cr-bed" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.9, delay: li * 0.07, ease: [0.2, 0.8, 0.2, 1] }} />
                <motion.div className="cr-lit" style={{ background: color }} initial={false} animate={{ scaleX: far / 100 }} transition={spring} />
                {b.courses.map((c, k) => {
                  const got = items.filter(i => i.bu === b.bu && i.course.id === c.id && i.course.code === c.code && i.state === 'ok').length
                  return (
                    <div key={`${c.id}-${c.code}`}>
                      <motion.div className="cr-stop" style={{ left: `${stopX(n, k)}%`, color: got ? color : undefined }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 16, delay: 0.35 + li * 0.07 + k * 0.12 }}>
                        <Pin />
                        {got > 0 && <span key={got} className="cr-ring" style={{ borderColor: color }} />}
                      </motion.div>
                      <div className="cr-sname" style={{ left: `${stopX(n, k)}%` }}>{c.title}</div>
                    </div>
                  )
                })}
                <AnimatePresence>
                  {cars.map(c => (
                    <motion.div key={c.id} className="cr-car" style={{ zIndex: c.now ? 5 : c.tag ? 3 : 2 }}
                      initial={{ y: -170, opacity: 0, left: `${c.x}%`, x: c.dx }}
                      animate={{ y: 0, opacity: 1, left: `${c.x}%`, x: c.dx }}
                      exit={{ left: '100%', opacity: 0, transition: { duration: 0.45, ease: [0.4, 0, 0.3, 1], opacity: { delay: 0.35, duration: 0.1 } } }}
                      transition={{ left: spring, x: spring, y: { type: 'spring', stiffness: 260, damping: 17, delay: li * 0.05 + c.q * 0.06 }, opacity: { duration: 0.2, delay: li * 0.05 + c.q * 0.06 } }}>
                      <Bike idle={!c.now} style={{ ['--v-box' as string]: c.fill, ['--v-jac' as string]: c.fill }} />
                      {c.tag && <b className="cr-d">{c.ref}</b>}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          )
        })}
      </div>
      <svg className="cr-conn" viewBox={`0 0 ${CONN_W} ${H}`} style={{ height: H }} aria-hidden>
        {bus.map((b, i) => {
          const lit = arrived.some(a => a.line === i)
          return <motion.path key={b.bu} d={path(i)} fill="none" strokeWidth={16} style={{ stroke: lit ? lineColor(i) : 'var(--road)', transition: 'stroke .5s' }} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.6 + i * 0.05 }} />
        })}
        {dots.map(d => <circle key={d.id} r={9} className="cr-fly" style={{ fill: lineColor(d.line), offsetPath: `path('${path(d.line)}')` }} onAnimationEnd={() => setDots(x => x.filter(y => y.id !== d.id))} />)}
      </svg>
      <div className={`cr-term${finished && !bad && !unknown ? ' done' : ''}`}>
        <div className="cr-d text-[22px] leading-tight">VMP</div>
        <Digits value={ok} />
        <div className="cr-mut text-[13px] num">{items.length ? `จาก ${items.length} รายการ` : 'รอรายชื่อ'}</div>
        {bad > 0 && <div className="text-[13px] text-danger num">ไม่สำเร็จ {bad}</div>}
        {unknown > 0 && <div className="text-[13px] text-attention num">ไม่ทราบผล {unknown}</div>}
      </div>
    </div>
  )
}

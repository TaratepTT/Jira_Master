'use client'

import '@fontsource/chakra-petch/600.css'
import '@fontsource/ibm-plex-sans-thai-looped/400.css'
import '@fontsource/ibm-plex-sans-thai-looped/600.css'
import './control-room.css'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import AppShell from '@/components/layout/AppShell'
import { useAuth } from '@/components/auth/AuthContext'
import { useDialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import BuSelect from '@/components/lms/BuSelect'
import ProgressRail, { type RailMode } from '@/components/lms/ProgressRail'
import TrackMap from '@/components/lms/TrackMap'
import { STATE_LABEL, type Item, type Row } from '@/components/lms/types'
import { downloadLmsTemplate, getLmsConfig, parseLmsFile, sendLmsStatus, type LmsBu, type LmsCourse, type LmsImportRow } from '@/lib/api'

// อัปเดตผลอบรม LMS, one page: token + date + file, the map, the progress line, and the list with each result.
// The VMP token lives in this component's state only: a refresh clears it.

type Pause = 'token' | 'user' | 'fails' | null

const errMsg = (e: unknown, fallback: string) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback
const pad = (n: number) => String(n).padStart(2, '0')
const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` }
const toApi = (v: string) => (v.length === 16 ? `${v}:00` : v.slice(0, 19)).replace('T', ' ')
const cleanToken = (t: string) => t.trim().replace(/^bearer\s+/i, '')
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
const REF_ID = /^[A-Za-z0-9_-]{1,40}$/
const MAX_FAILS = 3 // the same failure in a row usually means the target is down: stop and ask
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

function tokenExp(token: string): number | null | undefined { // undefined = not a JWT, null = no expiry in it
  const p = cleanToken(token).split('.')
  if (p.length !== 3) return undefined
  try { const exp = JSON.parse(atob(p[1].replace(/-/g, '+').replace(/_/g, '/'))).exp; return typeof exp === 'number' ? exp * 1000 : null } catch { return undefined }
}

interface Checked { r: Row; send: LmsCourse[]; msg: string; need: boolean }

// memo: with 500 riders only the row being sent may re-render
const RiderRow = memo(function RiderRow({ v, items, bus, order, locked, running, onBu, onRemove, onRetry }: {
  v: Checked; items: Item[]; bus: LmsBu[]; order: number; locked: boolean; running: boolean
  onBu: (id: number, bu: string) => void; onRemove: (id: number) => void; onRetry: (id: number) => void
}) {
  const { r } = v
  const bad = items.some(i => i.state === 'fail' || i.state === 'unknown')
  const name = r.refId || `แถว ${r.row}`
  return (
    <div role="listitem" className={`cr-row${items.some(i => i.state === 'sending') ? ' now' : ''}${order < 25 ? ' in' : ''}`} style={order < 25 ? { animationDelay: `${order * 0.035}s` } : undefined}>
      <span className="cr-mut num pt-1.5 text-[13px]">{r.row ? `แถว ${r.row}` : 'เพิ่มเอง'}</span>
      <strong className="cr-d break-all pt-1 text-[17px] leading-snug">{r.refId || '(ว่าง)'}</strong>
      <div>{r.problem ? null : <BuSelect bus={bus} value={r.bu} onChange={bu => onBu(r.id, bu)} label={`BU ของ ${name}`} disabled={locked} />}</div>
      <div className="pt-1.5">
        {items.map(i => (
          <div key={i.id} className="cr-cs">
            <span className="min-w-0"><span className="block leading-snug">{i.course.title}</span><span className="cr-mut block break-words text-[12.5px]">ID {i.course.id}, รหัส {i.course.code}{i.note ? <span className={i.state === 'ok' ? '' : 'text-danger'}>, {i.note}</span> : null}</span></span>
            <span key={i.state} className={`cr-flap ${i.state}`}>{STATE_LABEL[i.state]}</span>
          </div>
        ))}
        {v.msg && <span className={v.need ? 'text-danger' : 'cr-mut'}>{v.msg}</span>}
      </div>
      <div className="text-right">
        {!locked && <button type="button" className="cr-btn" aria-label={`เอา ${name} ออก`} onClick={() => onRemove(r.id)}>เอาออก</button>}
        {locked && bad && !running && <button type="button" className="cr-btn" aria-label={`ส่ง ${name} ใหม่`} onClick={() => onRetry(r.id)}>ส่งใหม่</button>}
      </div>
    </div>
  )
}, (a, b) => a.v.r === b.v.r && a.v.msg === b.v.msg && a.bus === b.bus && a.order === b.order && a.locked === b.locked && a.running === b.running
  && a.onBu === b.onBu && a.onRemove === b.onRemove && a.onRetry === b.onRetry && a.items.length === b.items.length && a.items.every((x, i) => x === b.items[i]))
const NONE: Item[] = []

export default function LmsStatusPage() {
  const { isAdmin, isChecking } = useAuth()
  const { confirm, notify } = useDialog()
  const toast = useToast()
  const [bus, setBus] = useState<LmsBu[]>([])
  const [maxRows, setMaxRows] = useState(500)
  const [loadError, setLoadError] = useState('')
  const [token, setToken] = useState('')
  const [when, setWhen] = useState('')
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [drag, setDrag] = useState(false)
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [sent, setSent] = useState<Item[] | null>(null) // null = nothing sent yet, the list can still change
  const [running, setRunning] = useState(false)
  const [pause, setPause] = useState<Pause>(null)
  const [eta, setEta] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const batch = useRef('')
  const stop = useRef(false)
  const busy = useRef(false)
  const nextId = useRef(1)

  useIsoLayoutEffect(() => { document.documentElement.classList.add('cr-page'); return () => document.documentElement.classList.remove('cr-page') }, [])
  const loadConfig = useCallback(() => {
    setLoadError('')
    getLmsConfig().then(c => { setBus(c.bus); setMaxRows(c.maxRows) }).catch(e => setLoadError(errMsg(e, 'โหลดรายการหลักสูตรไม่สำเร็จ')))
  }, [])
  useEffect(() => { if (!isChecking && isAdmin) loadConfig() }, [isChecking, isAdmin, loadConfig])
  useEffect(() => { setWhen(nowLocal()); setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { stop.current = false; return () => { stop.current = true } }, []) // leaving the page stops the loop

  // What each row will really send: a course an earlier row already sends for the same rider is left out
  const view = useMemo(() => {
    const seen = new Map<string, number>()
    return rows.map((r): Checked => {
      if (r.problem) return { r, send: [], msg: `${r.problem} จะไม่ส่ง`, need: false }
      if (!r.bu) return { r, send: [], msg: r.buText ? `ในไฟล์เขียน BU ว่า "${r.buText}" เลือก BU ก่อน` : 'เลือก BU ก่อน จึงจะรู้หลักสูตร', need: true }
      let dup = -1
      const send = (bus.find(b => b.bu === r.bu)?.courses ?? []).filter(c => {
        const k = `${r.refId.toUpperCase()}|${c.id}|${c.code}`, first = seen.get(k)
        if (first !== undefined) { dup = first; return false }
        seen.set(k, r.row); return true
      })
      const where = dup > 0 ? `แถว ${dup}` : 'คนที่เพิ่มไว้แล้ว'
      return { r, send, msg: !send.length ? `ซ้ำกับ${where} จะไม่ส่ง` : dup >= 0 ? `บางหลักสูตรซ้ำกับ${where} จึงไม่ส่งซ้ำ` : '', need: false }
    })
  }, [rows, bus])
  const planned = useMemo(() => view.flatMap(v => v.send.map((c): Item => ({ id: `${v.r.id}-${c.id}-${c.code}`, rowId: v.r.id, refId: v.r.refId, bu: v.r.bu as string, course: c, state: 'wait', note: '' }))), [view])
  const items = sent ?? planned
  const byRow = useMemo(() => { const m = new Map<number, Item[]>(); for (const i of items) { const l = m.get(i.rowId); if (l) l.push(i); else m.set(i.rowId, [i]) } return m }, [items])

  const count = (s: Item['state']) => items.filter(i => i.state === s).length
  const left = count('wait') + count('sending'), bad = count('fail') + count('unknown')
  const people = new Set(items.filter(i => i.state === 'wait').map(i => i.refId.toUpperCase())).size
  const need = view.filter(v => v.need)
  const finished = !!sent && !running && left === 0
  const unfinished = !!sent && left > 0
  useEffect(() => {
    if (!unfinished) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unfinished])

  // ── token signal ──
  const exp = tokenExp(token), hasToken = !!token.trim()
  const secs = typeof exp === 'number' ? Math.floor((exp - now) / 1000) : null
  const lamp = !hasToken ? '' : exp === undefined || (secs !== null && secs <= 0) ? 'r' : secs !== null && secs < 120 ? 'a' : 'g'
  const tokenOk = lamp === 'a' || lamp === 'g'
  const clock = !hasToken ? 'ยังไม่มี' : exp === undefined ? 'ไม่ถูกรูปแบบ' : secs === null ? 'พร้อมใช้' : secs <= 0 ? 'หมดอายุ' : `${Math.floor(secs / 60)}:${pad(secs % 60)}`
  const future = !!when && now > 0 && new Date(when).getTime() > now + 60_000

  // ── list ──
  const addRows = async (list: LmsImportRow[], replaceFile: boolean) => {
    const keep = replaceFile ? rows.filter(r => r.row === 0) : rows
    if (keep.length + list.length > maxRows) { await notify({ title: 'รายชื่อเกินกำหนด', message: `ส่งได้ครั้งละไม่เกิน ${maxRows} แถว แบ่งเป็นหลายไฟล์ก่อน`, tone: 'danger' }); return false }
    setRows([...keep, ...list.map(r => ({ ...r, id: nextId.current++ }))].sort((a, b) => (a.row || 1e9) - (b.row || 1e9)))
    return true
  }
  const pick = async (f: File | undefined) => {
    if (!f || reading || sent) return
    setReading(true)
    try { if (await addRows(await parseLmsFile(f), true)) setFileName(f.name) }
    catch (e) { await notify({ title: 'อ่านไฟล์ไม่ได้', message: errMsg(e, 'ลองใหม่อีกครั้ง'), tone: 'danger' }) }
    finally { setReading(false) }
  }
  const addTyped = async () => {
    // one rider per line; a BU after the ID (two columns copied from Excel) is read too
    const list = typed.split('\n').map(l => l.trim()).filter(Boolean).map((l): LmsImportRow => {
      const [, id, bu] = /^([^\s,;]+)[\s,;]*(.*)$/.exec(l) ?? ['', l, '']
      return { row: 0, refId: id, buText: bu, bu: bus.find(b => norm(b.bu) === norm(bu))?.bu ?? null, problem: REF_ID.test(id) ? null : 'Rider ID มีอักขระที่ใช้ไม่ได้' }
    })
    if (list.length && await addRows(list, false)) { setTyped(''); setTyping(false) }
  }
  const onBu = useCallback((id: number, bu: string) => setRows(p => p.map(r => (r.id === id ? { ...r, bu } : r))), [])
  const onRemove = useCallback((id: number) => setRows(p => p.filter(r => r.id !== id)), [])
  const fillNeed = (bu: string) => setRows(p => p.map(r => (!r.bu && !r.problem ? { ...r, bu } : r)))

  // ── sending: every waiting item, one at a time. `list` is the working copy; the state mirrors it ──
  const run = async (list: Item[], only?: number) => {
    if (busy.current) return
    busy.current = true; stop.current = false
    setRunning(true); setPause(null); setEta(null)
    let why: Pause = null, fails = 0, done = 0
    const began = performance.now()
    const put = (k: number, p: Partial<Item>) => { list[k] = { ...list[k], ...p }; setSent([...list]) }
    for (let k = 0; k < list.length; k++) {
      const it = list[k]
      if (it.state !== 'wait' || (only !== undefined && it.rowId !== only)) continue
      if (stop.current) { why = 'user'; break }
      put(k, { state: 'sending', note: '' })
      try {
        const r = await sendLmsStatus({ token: cleanToken(token), refId: it.refId, bu: it.bu, courseId: it.course.id, completedAt: toApi(when), batchId: batch.current })
        if (r.tokenExpired) { put(k, { state: 'wait', note: '' }); why = 'token'; break }
        const note = [r.status ? `HTTP ${r.status}` : '', r.error ?? '', r.ok ? '' : r.response.slice(0, 300)].filter(Boolean).join(' ')
        put(k, { state: r.ok ? 'ok' : r.unknown ? 'unknown' : 'fail', note })
        fails = r.ok ? 0 : fails + 1
      } catch (e) {
        const st = (e as { response?: { status?: number } })?.response?.status
        // 429 and 503 are answered before anything is sent, so the item simply waits
        if (st === 429 || st === 503) { put(k, { state: 'wait', note: errMsg(e, '') }); why = 'fails'; break }
        put(k, st ? { state: 'fail', note: errMsg(e, `HTTP ${st}`) } : { state: 'unknown', note: 'การเชื่อมต่อกับ CTS ขาด' })
        fails++
      }
      done++
      setEta(Math.ceil((((performance.now() - began) / done) * list.filter(x => x.state === 'wait').length) / 1000))
      if (fails >= MAX_FAILS && list.some(x => x.state === 'wait')) { why = 'fails'; break }
    }
    const rest = list.some(i => i.state === 'wait')
    busy.current = false
    setRunning(false); setPause(why ?? (rest ? 'user' : null))
    if (!rest) {
      const n = list.filter(i => i.state !== 'ok').length
      toast.show(n ? { text: `ส่งครบแล้ว ไม่สำเร็จ ${n} รายการ`, tone: 'danger' } : { text: `ส่งสำเร็จทั้งหมด ${list.length} รายการ`, tone: 'ok' })
    }
  }
  const go = () => {
    if (!sent) batch.current = `lms-${Date.now().toString(36)}`
    void run([...items])
  }
  const retry = async (rowId: number) => {
    const mine = (i: Item) => i.rowId === rowId && (i.state === 'fail' || i.state === 'unknown')
    if (!tokenOk) { await notify({ title: 'ต้องใช้ token ใหม่', message: 'วาง token ของ VMP ด้านบนก่อน แล้วกดส่งใหม่', tone: 'danger' }); return }
    if (items.some(i => mine(i) && i.state === 'unknown') && !(await confirm({ title: 'ส่งรายการที่ไม่ทราบผลอีกครั้ง?', message: 'รอบก่อนอาจส่งถึง VMP แล้ว ตรวจใน VMP ก่อนเพื่อไม่ให้ส่งซ้ำ', confirmLabel: 'ส่งอีกครั้ง' }))) return
    void run(items.map(i => (mine(i) ? { ...i, state: 'wait' as const, note: '' } : i)), rowId)
  }
  const retryRef = useRef(retry); retryRef.current = retry
  const onRetry = useCallback((id: number) => { void retryRef.current(id) }, [])
  const reset = async () => {
    if (left > 0 && !(await confirm({ title: 'เริ่มชุดใหม่?', message: `ยังมี ${left} รายการที่ยังไม่ได้ส่ง รายการเหล่านี้จะหายไป`, confirmLabel: 'เริ่มชุดใหม่', tone: 'danger' }))) return
    setSent(null); setRows([]); setFileName(''); setTyped(''); setPause(null); setEta(null); setWhen(nowLocal())
  }

  // ── wording ──
  const dead = !!sent && !running && left > 0 && (pause === 'token' || !tokenOk)
  const blocked = running ? 'กำลังส่ง' : finished ? 'ส่งครบแล้ว' : !rows.length ? 'ยังไม่มีรายชื่อ' : need.length ? 'เลือก BU ให้ครบก่อน' : !left ? 'ไม่มีรายการให้ส่ง'
    : !hasToken ? 'วาง token ก่อน' : !tokenOk || pause === 'token' ? 'ต้องใช้ token ใหม่' : !when ? 'เลือกวันเวลาก่อน' : ''
  const headline = running ? 'กำลังเดินรถ' : finished ? (bad ? `เดินรถครบแล้ว ไม่สำเร็จ ${bad} รายการ` : 'ถึง VMP ครบทุกคน') : !rows.length ? 'วางไฟล์เพื่อจัดรถเข้าสาย' : sent ? (dead ? 'หยุดที่สัญญาณแดง' : 'หยุดรถไว้') : need.length ? `มี ${need.length} คนยังไม่มีสาย` : 'พร้อมออกรถ'
  const sub = running ? 'อย่าปิดหรือเปลี่ยนหน้านี้' : finished ? (bad ? 'กด "ส่งใหม่" ในรายชื่อเฉพาะคนที่ไม่สำเร็จ' : 'บันทึกในประวัติการใช้งานทุกรายการแล้ว') : !rows.length ? 'แต่ละสายคือ BU แต่ละสถานีคือหลักสูตรที่จะส่ง' : sent ? `เหลือ ${left} รายการ` : 'กดแล้วส่งทันที VMP จะขึ้นว่าผ่าน และยกเลิกจาก CTS ไม่ได้'
  const mode: RailMode = running ? 'run' : finished ? (bad ? 'mixed' : 'end') : dead || pause === 'fails' ? 'stop' : 'pause'

  if (!isChecking && !isAdmin) return (
    <AppShell><div className="rounded-lg border border-dashed border-line-strong py-16 text-center text-muted">หน้านี้สำหรับ Admin เท่านั้น</div></AppShell>
  )

  return (
    <AppShell>
      <MotionConfig reducedMotion="user">
        <div className="cr">
          <h1 className="cr-d">อัปเดตผลอบรม LMS</h1>
          <p className="cr-mut mb-5 mt-0.5">ส่งผลเรียนของไรเดอร์เข้า VMP สำหรับคนที่ผลไม่ sync มาเอง ดูได้ว่าใครถึงไหนแล้ว</p>
          {loadError && <div className="cr-alert !mt-0 mb-4" role="alert">{loadError}<button type="button" className="cr-btn" onClick={loadConfig}>ลองใหม่</button></div>}

          <section className="cr-desk" aria-label="ตั้งค่าการส่ง">
            <div className="flex items-center gap-5">
              <div className="cr-mast" role="img" aria-label={lamp === 'g' ? 'token ใช้ได้' : lamp === 'a' ? 'token ใกล้หมดอายุ' : lamp === 'r' ? 'token ใช้ไม่ได้' : 'ยังไม่มี token'}>
                {(['r', 'a', 'g'] as const).map(c => <div key={c} className={`cr-lamp ${c}${lamp === c ? ' on' : ''}`} />)}
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="lms-token" className="font-semibold">Token ของ VMP</label>
                <div className="cr-d num text-[30px] leading-[1.5]" data-testid="lms-clock">{clock}</div>
                <input id="lms-token" type="password" className="cr-in" value={token} disabled={running} onChange={e => { setToken(e.target.value); setPause(p => (p === 'token' ? 'user' : p)) }} placeholder="วาง token ของ VMP" autoComplete="new-password" spellCheck={false} data-1p-ignore data-lpignore="true" />
                <p className="cr-mut mt-1 text-[12.5px]">ไม่บันทึกไว้ หายเมื่อรีเฟรชหน้า</p>
              </div>
            </div>
            <div className="flex flex-col justify-center">
              <label htmlFor="lms-when" className="mb-1.5 font-semibold">วันเวลาที่เรียนจบ</label>
              <input id="lms-when" type="datetime-local" step={1} className="cr-in num" value={when} disabled={!!sent} onChange={e => setWhen(e.target.value)} />
              <span className={`mt-1.5 text-[12.5px] ${future ? 'text-attention' : 'cr-mut'}`}>{future ? 'วันเวลานี้ยังมาไม่ถึง ตรวจอีกครั้ง' : 'ใช้ค่าเดียวกันทุกคน'}</span>
            </div>
            <div className="flex flex-col justify-center gap-2">
              <label className={`cr-drop${fileName ? ' has' : ''}${drag ? ' over' : ''}${sent ? ' lock' : ''}`}
                onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]) }}>
                <span className="cr-d break-all text-[18px]">{reading ? 'กำลังอ่านไฟล์' : fileName || 'วางไฟล์รายชื่อที่นี่'}</span>
                <span className="cr-mut num text-[13px]">{fileName ? `อ่านได้ ${rows.filter(r => r.row).length} แถว${sent ? '' : ' กดเพื่อเปลี่ยนไฟล์'}` : '.xlsx .csv .json มีคอลัมน์ ref_id และ BU'}</span>
                <input type="file" accept=".xlsx,.xls,.csv,.json" className="sr-only" aria-label="เลือกไฟล์รายชื่อไรเดอร์" disabled={reading || !!sent || !bus.length} onChange={e => { void pick(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              {!sent && (
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
                  <button type="button" className="cr-link" onClick={() => downloadLmsTemplate().catch(() => notify({ title: 'โหลดไฟล์ตัวอย่างไม่สำเร็จ', message: 'ลองใหม่อีกครั้ง', tone: 'danger' }))}>โหลดไฟล์ตัวอย่าง</button>
                  <button type="button" className="cr-link" aria-expanded={typing} onClick={() => setTyping(t => !t)}>พิมพ์ Rider ID เอง</button>
                </div>
              )}
              <AnimatePresence initial={false}>
                {typing && !sent && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <label htmlFor="lms-ids" className="sr-only">Rider ID บรรทัดละ 1 คน</label>
                    <textarea id="lms-ids" rows={3} className="cr-in" value={typed} onChange={e => setTyped(e.target.value)} placeholder={"บรรทัดละ 1 คน ใส่ BU ต่อท้ายได้\nI7E1T2 LOTUS's"} spellCheck={false} />
                    <button type="button" className="cr-btn mt-1.5" disabled={!typed.trim() || !bus.length} onClick={addTyped}>เพิ่มเข้ารายชื่อ</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          <section className="cr-map" aria-label="แผนที่การส่ง">
            <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div aria-live="polite"><h2 className="cr-d text-[20px]">{headline}</h2><p className="cr-mut text-[13px]">{sub}</p></div>
              <div className="flex flex-wrap items-center gap-3">
                {sent && !running && <button type="button" className="cr-btn" onClick={reset}>เริ่มชุดใหม่</button>}
                {!finished && <button type="button" className="cr-go cr-d num" disabled={!!blocked} onClick={go}>{blocked || (sent ? `ส่งต่ออีก ${left} รายการ` : `ส่ง ${people} คน ${left} รายการ`)}</button>}
              </div>
            </div>
            <AnimatePresence>
              {!running && left > 0 && (dead || pause === 'fails') && (
                <motion.div key="alert" className="cr-alert" role="alert" initial={{ y: -20, scaleY: 0.6, opacity: 0 }} animate={{ y: 0, scaleY: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}>
                  <strong className="cr-d text-[18px]">{dead ? 'token หมดอายุ รถทุกคันหยุดแล้ว' : 'หยุดชั่วคราว ปลายทางมีปัญหา'}</strong>
                  <span>{dead ? 'วาง token ใหม่ในช่องด้านบนแล้วกดส่งต่อ คนที่สำเร็จแล้วจะไม่ถูกส่งซ้ำ' : 'ดูสาเหตุในรายชื่อก่อนกดส่งต่อ'}</span>
                </motion.div>
              )}
              {!sent && need.length > 0 && (
                <motion.div key="lost" className="cr-lost" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ type: 'spring', stiffness: 420, damping: 22 }}>
                  <strong className="cr-d break-all text-[18px]">{need.slice(0, 4).map(v => v.r.refId).join(', ')}{need.length > 4 ? ` และอีก ${need.length - 4} คน` : ''}</strong>
                  <span>{need.length > 1 ? 'ยังไม่มี BU เลือกให้ทุกคนที่นี่ หรือเลือกทีละคนในรายชื่อ' : need[0].msg}</span>
                  <div className="w-[180px]"><BuSelect bus={bus} value={null} onChange={fillNeed} label="ใส่ BU ให้ทุกคนที่ยังไม่มี" /></div>
                </motion.div>
              )}
            </AnimatePresence>
            {bus.length > 0 && <TrackMap bus={bus} rows={rows} items={items} halted={dead} finished={finished} />}
          </section>

          <AnimatePresence>{sent && <ProgressRail key="prog" items={items} mode={mode} etaSec={eta} onStop={() => { stop.current = true }} />}</AnimatePresence>

          {rows.length > 0 && (
            <section className="mt-7" aria-label="รายชื่อ">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="cr-d text-[20px]">รายชื่อ</h2>
                <p className="cr-mut text-[13px]">ทุกรายการบันทึกชื่อผู้ส่งและ IP ในประวัติการใช้งาน ไม่มี token</p>
              </div>
              <div role="list">{view.map((v, i) => <RiderRow key={v.r.id} v={v} items={byRow.get(v.r.id) ?? NONE} bus={bus} order={i} locked={!!sent} running={running} onBu={onBu} onRemove={onRemove} onRetry={onRetry} />)}</div>
            </section>
          )}
        </div>
      </MotionConfig>
    </AppShell>
  )
}

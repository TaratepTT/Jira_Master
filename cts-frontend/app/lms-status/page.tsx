'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppShell, { PageHeader } from '@/components/layout/AppShell'
import { useAuth } from '@/components/auth/AuthContext'
import { useDialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { downloadLmsTemplate, getLmsConfig, parseLmsFile, sendLmsStatus, type LmsBu, type LmsCourse, type LmsImportRow } from '@/lib/api'

// อัปเดตผลอบรม LMS: 1) token + date + file  2) check every row  3) send one by one, with the result of each.
// The VMP token lives in this component's state only: a refresh clears it.

type Step = 'input' | 'check' | 'send'
type ItemState = 'wait' | 'sending' | 'ok' | 'fail' | 'unknown'
interface Row extends LmsImportRow { id: number }
interface Item { id: string; refId: string; bu: string; course: LmsCourse; state: ItemState; note: string }
type Pause = 'token' | 'user' | 'fails' | null

const errMsg = (e: unknown, fallback: string) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback
const pad = (n: number) => String(n).padStart(2, '0')
const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` }
const toApi = (v: string) => (v.length === 16 ? `${v}:00` : v.slice(0, 19)).replace('T', ' ')
const cleanToken = (t: string) => t.trim().replace(/^bearer\s+/i, '')
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
const REF_ID = /^[A-Za-z0-9_-]{1,40}$/
const MAX_FAILS = 3 // the same failure in a row usually means the target is down: stop and ask

function tokenExp(token: string): number | null | undefined { // undefined = not a JWT, null = no expiry in it
  const p = cleanToken(token).split('.')
  if (p.length !== 3) return undefined
  try { const exp = JSON.parse(atob(p[1].replace(/-/g, '+').replace(/_/g, '/'))).exp; return typeof exp === 'number' ? exp * 1000 : null } catch { return undefined }
}

const STATE: Record<ItemState, { label: string; cls: string }> = {
  wait: { label: 'รอส่ง', cls: 'bg-sunken text-muted' },
  sending: { label: 'กำลังส่ง', cls: 'bg-accent-soft text-accent' },
  ok: { label: 'สำเร็จ', cls: 'bg-ok-soft text-ok' },
  fail: { label: 'ไม่สำเร็จ', cls: 'bg-danger-soft text-danger' },
  unknown: { label: 'ไม่ทราบผล', cls: 'bg-attention-soft text-attention' },
}
const Badge = ({ cls, children }: { cls: string; children: React.ReactNode }) => <span className={`inline-block rounded px-1.5 py-0.5 text-[12px] font-medium leading-tight ${cls}`}>{children}</span>

function TokenField({ id, label, value, onChange, now }: { id: string; label: string; value: string; onChange: (v: string) => void; now: number }) {
  const exp = tokenExp(value)
  const left = typeof exp === 'number' ? Math.floor((exp - now) / 1000) : null
  const msg = !value.trim() ? null
    : exp === undefined ? { t: 'token ไม่ถูกรูปแบบ', c: 'text-danger' }
    : left === null ? { t: 'อ่านเวลาหมดอายุไม่ได้', c: 'text-muted' }
    : left <= 0 ? { t: 'token หมดอายุแล้ว', c: 'text-danger' }
    : { t: `ใช้ได้อีก ${Math.floor(left / 60)} นาที ${left % 60} วินาที`, c: left < 120 ? 'text-attention' : 'text-ok' }
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium text-ink">{label}</label>
      <input id={id} type="password" className="field font-mono" value={value} onChange={e => onChange(e.target.value)} placeholder="วาง token ของ VMP" autoComplete="new-password" spellCheck={false} data-1p-ignore data-lpignore="true" />
      <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-[12.5px]">
        <span className={`num ${msg?.c ?? 'text-muted'}`}>{msg?.t ?? 'ยังไม่ได้วาง token'}</span>
        <span className="text-muted">ไม่บันทึกไว้ หายเมื่อรีเฟรชหน้า</span>
      </div>
    </div>
  )
}

export default function LmsStatusPage() {
  const { isAdmin, isChecking } = useAuth()
  const { confirm, notify } = useDialog()
  const toast = useToast()
  const [bus, setBus] = useState<LmsBu[]>([])
  const [maxRows, setMaxRows] = useState(500)
  const [loadError, setLoadError] = useState('')
  const [step, setStep] = useState<Step>('input')
  const [token, setToken] = useState('')
  const [when, setWhen] = useState('')
  const [reason, setReason] = useState('')
  const [file, setFile] = useState<{ name: string; rows: LmsImportRow[] } | null>(null)
  const [reading, setReading] = useState(false)
  const [drag, setDrag] = useState(false)
  const [pasted, setPasted] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [checked, setChecked] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [running, setRunning] = useState(false)
  const [pause, setPause] = useState<Pause>(null)
  const [now, setNow] = useState(0)
  const batch = useRef('')
  const source = useRef<{ file: unknown; pasted: string | null }>({ file: null, pasted: null }) // what the checked rows were made from
  const stop = useRef(false)
  const busy = useRef(false)

  const loadConfig = useCallback(() => {
    setLoadError('')
    getLmsConfig().then(c => { setBus(c.bus); setMaxRows(c.maxRows) }).catch(e => setLoadError(errMsg(e, 'โหลดรายการหลักสูตรไม่สำเร็จ')))
  }, [])
  useEffect(() => { if (!isChecking && isAdmin) loadConfig() }, [isChecking, isAdmin, loadConfig])
  useEffect(() => { setWhen(nowLocal()); setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { stop.current = false; return () => { stop.current = true } }, []) // leaving the page stops the loop

  const left = items.filter(i => i.state === 'wait').length
  const unfinished = step === 'send' && (running || left > 0)
  useEffect(() => {
    if (!unfinished) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unfinished])

  const coursesOf = useCallback((bu: string | null) => bus.find(b => b.bu === bu)?.courses ?? [], [bus])

  // What each row will really send: a course already sent for the same rider by an earlier row is left out
  const view = useMemo(() => {
    const seen = new Map<string, number>()
    return rows.map(r => {
      if (r.problem) return { r, send: [] as LmsCourse[], msg: `${r.problem} ข้าม`, cls: 'bg-attention-soft text-attention', need: false }
      if (!r.bu) return { r, send: [] as LmsCourse[], msg: r.buText ? `ไม่รู้จัก "${r.buText}" เลือก BU` : 'เลือก BU', cls: 'bg-danger-soft text-danger', need: true }
      let dup = 0
      const send = coursesOf(r.bu).filter(c => {
        const k = `${r.refId.toUpperCase()}|${c.id}|${c.code}`, first = seen.get(k)
        if (first !== undefined) { dup = first; return false }
        seen.set(k, r.row); return true
      })
      return { r, send, msg: !send.length ? `ซ้ำแถว ${dup} ข้าม` : dup ? `พร้อมส่ง บางหลักสูตรซ้ำแถว ${dup}` : 'พร้อมส่ง', cls: send.length ? 'bg-ok-soft text-ok' : 'bg-attention-soft text-attention', need: false }
    })
  }, [rows, coursesOf])
  const total = view.reduce((n, v) => n + v.send.length, 0)
  const people = new Set(view.filter(v => v.send.length).map(v => v.r.refId.toUpperCase())).size
  const needBu = view.filter(v => v.need).length
  const skipped = view.filter(v => !v.need && !v.send.length).length

  const pick = async (f: File | undefined) => {
    if (!f || reading) return
    setReading(true)
    try { setFile({ name: f.name, rows: await parseLmsFile(f) }) }
    catch (e) { await notify({ title: 'อ่านไฟล์ไม่ได้', message: errMsg(e, 'ลองใหม่อีกครั้ง'), tone: 'danger' }) }
    finally { setReading(false) }
  }

  const goCheck = async () => {
    const exp = tokenExp(token)
    const problems = [
      exp === undefined && 'วาง token ของ VMP ให้ถูกต้อง', typeof exp === 'number' && exp <= Date.now() && 'token หมดอายุแล้ว วางตัวใหม่',
      !when && 'เลือกวันเวลาที่เรียนจบ',
    ].filter(Boolean) as string[]
    // one rider per line; a BU after the ID (two columns copied from Excel) is read too
    const typed = pasted.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [, id, bu] = /^([^\s,;]+)[\s,;]*(.*)$/.exec(l) ?? ['', l, '']; return { id, bu } })
    const n = (file?.rows.length ?? 0) + typed.length
    if (!n) problems.push('เลือกไฟล์ หรือวาง Rider ID')
    if (n > maxRows) problems.push(`ส่งได้ครั้งละไม่เกิน ${maxRows} แถว`)
    if (problems.length) { await notify({ title: 'ข้อมูลยังไม่ครบ', message: problems.join(', '), tone: 'danger' }); return }
    // going back to fix the token or date must not undo the BUs already chosen
    if (source.current.file !== file || source.current.pasted !== pasted) {
      const base = file?.rows ?? []
      const from = base.reduce((m, r) => Math.max(m, r.row), 0)
      setRows([...base, ...typed.map((t, i): LmsImportRow => ({ row: from + i + 1, refId: t.id, buText: t.bu, bu: bus.find(b => norm(b.bu) === norm(t.bu))?.bu ?? null, problem: REF_ID.test(t.id) ? null : 'Rider ID มีอักขระที่ใช้ไม่ได้' }))].map((r, id) => ({ ...r, id })))
      source.current = { file, pasted }
    }
    setChecked(false); setStep('check'); window.scrollTo(0, 0)
  }

  // Sends every waiting item, one at a time. `list` is the working copy; the state only mirrors it.
  const run = async (list: Item[], tk: string, only?: (i: Item) => boolean) => {
    if (busy.current) return
    busy.current = true; stop.current = false
    setRunning(true); setPause(null)
    let why: Pause = null, fails = 0
    const put = (i: Item, p: Partial<Item>) => { Object.assign(i, p); setItems(list.map(x => ({ ...x }))) }
    for (const it of list) {
      if (it.state !== 'wait' || (only && !only(it))) continue
      if (stop.current) { why = 'user'; break }
      put(it, { state: 'sending', note: '' })
      try {
        const r = await sendLmsStatus({ token: cleanToken(tk), refId: it.refId, bu: it.bu, courseId: it.course.id, completedAt: toApi(when), reason: reason.trim(), batchId: batch.current })
        if (r.tokenExpired) { put(it, { state: 'wait', note: '' }); why = 'token'; break }
        const note = [r.status ? `HTTP ${r.status}` : '', r.error ?? '', r.ok ? '' : r.response.slice(0, 300)].filter(Boolean).join(' ')
        put(it, { state: r.ok ? 'ok' : r.unknown ? 'unknown' : 'fail', note })
        fails = r.ok ? 0 : fails + 1
      } catch (e) {
        const st = (e as { response?: { status?: number } })?.response?.status
        // 429 and 503 are answered before anything is sent, so the item simply waits
        if (st === 429 || st === 503) { put(it, { state: 'wait', note: errMsg(e, '') }); why = 'fails'; break }
        put(it, st ? { state: 'fail', note: errMsg(e, `HTTP ${st}`) } : { state: 'unknown', note: 'การเชื่อมต่อกับ CTS ขาด' })
        fails++
      }
      if (fails >= MAX_FAILS && list.some(x => x.state === 'wait')) { why = 'fails'; break }
    }
    busy.current = false
    const rest = list.some(i => i.state === 'wait')
    setRunning(false); setPause(why ?? (rest ? 'user' : null))
    if (!rest) {
      const bad = list.filter(i => i.state !== 'ok').length
      toast.show(bad ? { text: `ส่งครบแล้ว ไม่สำเร็จ ${bad} รายการ`, tone: 'danger' } : { text: `ส่งสำเร็จทั้งหมด ${list.length} รายการ`, tone: 'ok' })
    }
  }

  const start = async () => {
    const exp = tokenExp(token)
    if (typeof exp === 'number' && exp <= Date.now()) { await notify({ title: 'token หมดอายุแล้ว', message: 'กลับไปแก้แล้ววาง token ใหม่ รายชื่อยังอยู่ครบ', tone: 'danger' }); return }
    const list = view.flatMap(v => v.send.map((c): Item => ({ id: `${v.r.id}-${c.id}-${c.code}`, refId: v.r.refId, bu: v.r.bu as string, course: c, state: 'wait', note: '' })))
    batch.current = `lms-${Date.now().toString(36)}`
    setItems(list); setStep('send'); window.scrollTo(0, 0)
    void run(list, token)
  }
  const retry = async (refId: string, bu: string) => {
    const mine = (i: Item) => i.refId === refId && i.bu === bu && (i.state === 'fail' || i.state === 'unknown')
    if (items.some(i => mine(i) && i.state === 'unknown') && !(await confirm({ title: 'ส่งรายการที่ไม่ทราบผลอีกครั้ง?', message: 'รอบก่อนอาจส่งถึง VMP แล้ว ตรวจใน VMP ก่อนเพื่อไม่ให้ส่งซ้ำ', confirmLabel: 'ส่งอีกครั้ง' }))) return
    // only this rider: other waiting items stay for "ส่งต่อ"
    const list = items.map(i => (mine(i) ? { ...i, state: 'wait' as const, note: '' } : { ...i }))
    void run(list, token, i => i.refId === refId && i.bu === bu)
  }
  const reset = async () => {
    if (left > 0 && !(await confirm({ title: 'เริ่มชุดใหม่?', message: `ยังมี ${left} รายการที่ยังไม่ได้ส่ง รายการเหล่านี้จะหายไป`, confirmLabel: 'เริ่มชุดใหม่', tone: 'danger' }))) return
    setItems([]); setRows([]); setFile(null); setPasted(''); setPause(null); setWhen(nowLocal()); setStep('input'); source.current = { file: null, pasted: null }
  }

  const count = (s: ItemState) => items.filter(i => i.state === s).length
  const groups = useMemo(() => {
    const m = new Map<string, Item[]>()
    for (const i of items) { const k = `${i.refId}|${i.bu}`; m.set(k, [...(m.get(k) ?? []), i]) }
    return [...m.values()]
  }, [items])
  const tokenOk = (() => { const e = tokenExp(token); return e === null || (typeof e === 'number' && e > now) })()
  const th = 'px-3 py-2 text-left text-[12.5px] font-medium text-muted'
  const td = 'px-3 py-2 align-top'
  const future = !!when && now > 0 && new Date(when).getTime() > now + 60_000

  if (!isChecking && !isAdmin) return (
    <AppShell><PageHeader title="อัปเดตผลอบรม LMS" /><div className="rounded-lg border border-dashed border-line-strong py-16 text-center text-muted">หน้านี้สำหรับ Admin เท่านั้น</div></AppShell>
  )

  return (
    <AppShell>
      <PageHeader
        title={step === 'check' ? 'ตรวจก่อนส่ง' : 'อัปเดตผลอบรม LMS'}
        description={step === 'input' ? 'บันทึกใน VMP ว่าไรเดอร์ผ่านหลักสูตรแล้ว สำหรับคนที่ผลจาก LMS ไม่ sync มา ส่งได้หลายคนในครั้งเดียว'
          : step === 'check' ? 'ยังไม่ได้ส่งอะไรไป VMP' : `${groups.length} คน ${items.length} รายการ เรียนจบ ${toApi(when)}`}
      />
      {loadError && <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-sunken px-4 py-3 text-[13px] text-danger" role="alert">{loadError}<button className="btn" onClick={loadConfig}>ลองใหม่</button></div>}

      {step === 'input' && (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="panel panel-pad space-y-5">
            <TokenField id="lms-token" label="Token ของ VMP" value={token} onChange={setToken} now={now} />
            <div>
              <label htmlFor="lms-when" className="mb-1 block text-[13px] font-medium text-ink">วันเวลาที่เรียนจบ</label>
              <input id="lms-when" type="datetime-local" step={1} className="field num" value={when} onChange={e => setWhen(e.target.value)} />
              <p className={`mt-1 text-[12.5px] ${future ? 'text-attention' : 'text-muted'}`}>{future ? 'วันเวลานี้ยังมาไม่ถึง ตรวจอีกครั้ง' : 'ใช้ค่าเดียวกันทุกคนในไฟล์'}</p>
            </div>
            <div>
              <label htmlFor="lms-reason" className="mb-1 block text-[13px] font-medium text-ink">เลข ticket หรือเหตุผล <span className="font-normal text-muted">(ไม่บังคับ)</span></label>
              <input id="lms-reason" className="field" maxLength={200} value={reason} onChange={e => setReason(e.target.value)} placeholder="CTS-12345 ไรเดอร์เดิมก่อนมี API sync" />
              <p className="mt-1 text-[12.5px] text-muted">เก็บในประวัติการใช้งานของ CTS ไม่ส่งไป VMP</p>
            </div>
            <div>
              <h2 className="mb-1 text-[13px] font-medium text-ink">BU ที่ใช้ในไฟล์ได้</h2>
              <table className="w-full text-[13px]">
                <thead><tr className="border-b border-line bg-sunken"><th scope="col" className={th}>BU</th><th scope="col" className={th}>หลักสูตรที่จะยิง</th></tr></thead>
                <tbody>{bus.map(b => <tr key={b.bu} className="border-b border-line"><th scope="row" className={`${td} whitespace-nowrap text-left font-medium text-ink`}>{b.bu}</th><td className={`${td} text-muted`}>{b.courses.map(c => <span key={c.id} className="block" title={c.title}>{c.id} {c.code}</span>)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
          <section className="panel panel-pad space-y-5">
            <div>
              <h2 className="mb-1 text-[13px] font-medium text-ink">ไฟล์รายชื่อไรเดอร์</h2>
              <label
                onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]) }}
                className={`flex cursor-pointer flex-col items-center gap-1 rounded-md border border-dashed px-4 py-8 text-center transition-colors focus-within:border-accent ${drag ? 'border-accent bg-accent-soft' : 'border-line-strong bg-sunken hover:border-faint'}`}>
                <span className="text-[13.5px] font-medium text-accent">{reading ? 'กำลังอ่านไฟล์...' : 'เลือกไฟล์ หรือลากมาวางที่นี่'}</span>
                <span className="text-[12.5px] text-muted">.xlsx, .csv หรือ .json ไม่เกิน {maxRows} แถว</span>
                <input type="file" accept=".xlsx,.xls,.csv,.json" className="sr-only" aria-label="เลือกไฟล์รายชื่อไรเดอร์" disabled={reading} onChange={e => { void pick(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              {file && (
                <div className="mt-2 flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-[13px]">
                  <span className="min-w-0 break-words"><span className="font-medium text-ink">{file.name}</span> <span className="text-muted num">อ่านได้ {file.rows.length} แถว</span></span>
                  <button className="btn-quiet shrink-0" onClick={() => setFile(null)}>เอาออก</button>
                </div>
              )}
            </div>
            <div>
              <h2 className="mb-1 text-[13px] font-medium text-ink">ในไฟล์ใส่ 2 คอลัมน์</h2>
              <pre className="overflow-x-auto rounded-md bg-sunken p-3 text-[12.5px] leading-relaxed">{'ref_id      BU\nI7E1T2      LOTUS\'s\nA1B2C3      7-ELEVEN'}</pre>
              <button className="btn mt-2" onClick={() => downloadLmsTemplate().catch(() => notify({ title: 'โหลดไฟล์ตัวอย่างไม่สำเร็จ', message: 'ลองใหม่อีกครั้ง', tone: 'danger' }))}>โหลดไฟล์ตัวอย่าง</button>
            </div>
            <div>
              <label htmlFor="lms-ids" className="mb-1 block text-[13px] font-medium text-ink">หรือวาง Rider ID เอง</label>
              <textarea id="lms-ids" rows={3} className="field font-mono" value={pasted} onChange={e => setPasted(e.target.value)} placeholder="บรรทัดละ 1 คน แล้วเลือก BU ในหน้าถัดไป" spellCheck={false} />
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button className="btn-primary" onClick={goCheck} disabled={reading || !bus.length}>ตรวจรายชื่อก่อนส่ง</button>
              <span className="text-[12.5px] text-muted">ยังไม่ส่งอะไรไป VMP</span>
            </div>
          </section>
        </div>
      )}

      {step === 'check' && (
        <div className="space-y-6">
          <section className="panel panel-pad">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 className="section-title num">{people} คน รวม {total} รายการ</h2>
              <span className="text-[12.5px] text-attention num">{[needBu ? `ต้องเลือก BU อีก ${needBu} แถว` : '', skipped ? `ข้าม ${skipped} แถว` : ''].filter(Boolean).join(', ')}</span>
            </div>
            {needBu > 1 && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
                <label htmlFor="lms-fill">ใส่ BU ให้ทุกแถวที่ยังไม่มี</label>
                <select id="lms-fill" className="field !w-44" value="" onChange={e => { const v = e.target.value; setRows(p => p.map(r => (!r.bu && !r.problem ? { ...r, bu: v } : r))) }}>
                  <option value="" disabled>เลือก BU</option>{bus.map(b => <option key={b.bu}>{b.bu}</option>)}
                </select>
              </div>
            )}
            <div className="relative max-h-[60vh] overflow-auto">
              <table className="w-full min-w-[720px] text-[13px]">
                <thead className="sticky top-0 z-10 bg-sunken"><tr><th scope="col" className={th}>แถว</th><th scope="col" className={th}>Rider ID</th><th scope="col" className={th}>BU</th><th scope="col" className={th}>หลักสูตรที่จะยิง</th><th scope="col" className={th}>ผลตรวจ</th><th scope="col" className={th}><span className="sr-only">จัดการ</span></th></tr></thead>
                <tbody>{view.map(({ r, send, msg, cls, need }) => (
                  <tr key={r.id} className="border-b border-line">
                    <td className={`${td} num text-muted`}>{r.row}</td>
                    <th scope="row" className={`${td} break-all text-left font-mono font-medium text-ink`}>{r.refId || '(ว่าง)'}</th>
                    <td className={td}>
                      <select aria-label={`BU ของ ${r.refId || `แถว ${r.row}`}`} className={`field !w-36 ${need ? '!border-danger' : ''}`} value={r.bu ?? ''} disabled={!!r.problem} onChange={e => setRows(p => p.map(x => (x.id === r.id ? { ...x, bu: e.target.value } : x)))}>
                        <option value="" disabled>เลือก BU</option>{bus.map(b => <option key={b.bu}>{b.bu}</option>)}
                      </select>
                    </td>
                    <td className={`${td} text-ink`}>{send.length ? send.map(c => <span key={c.id} className="block" title={c.title}>{c.id} {c.code}</span>) : <span className="text-muted">{need ? 'ยังไม่รู้' : 'ไม่ส่ง'}</span>}</td>
                    <td className={td}><Badge cls={cls}>{msg}</Badge></td>
                    <td className={`${td} text-right`}><button className="btn-quiet" aria-label={`เอาแถว ${r.row} ออก`} onClick={() => setRows(p => p.filter(x => x.id !== r.id))}>เอาออก</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
          <section className="panel panel-pad">
            <h2 className="section-title mb-2">ค่าที่ส่งเหมือนกันทุกคน</h2>
            <dl className="flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
              {[['วันเวลาทั้ง 4 ช่อง', toApi(when)], ['เลขใบรับรอง', 'Mockup'], ['id', '4001'], ['learning_progress', '100'], ['learning_roadmap', '[0]'], ['status', 'true'], ['certificate_url, exam', 'null']].map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-muted">{k}</dt><dd className="num text-ink">{v}</dd></div>)}
            </dl>
            {future && <p className="mt-2 text-[12.5px] text-attention">วันเวลานี้ยังมาไม่ถึง ตรวจอีกครั้ง</p>}
          </section>
          <section className="panel panel-pad space-y-3">
            <p className="text-[13.5px] text-ink">VMP จะขึ้นว่าทุกคน<strong className="font-semibold">ผ่านหลักสูตรตามตารางนี้</strong>ทันที และยกเลิกจาก CTS ไม่ได้</p>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-start gap-2 text-[13.5px]"><input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={checked} onChange={e => setChecked(e.target.checked)} />ตรวจแล้วว่าเป็นไรเดอร์ที่เรียนจบ หรือได้รับอนุมัติให้ผ่าน</label>
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={() => setStep('input')}>กลับไปแก้</button>
                <button className="btn-primary" onClick={start} disabled={!checked || needBu > 0 || !total}>{needBu ? 'เลือก BU ให้ครบก่อน' : `ยืนยันส่ง ${people} คน ${total} รายการ`}</button>
              </div>
            </div>
          </section>
        </div>
      )}

      {step === 'send' && (
        <div className="space-y-6">
          {running && <div className="panel panel-pad flex flex-wrap items-center justify-between gap-3" role="status"><span className="text-[13.5px] text-ink num">กำลังส่ง {items.length - left - count('sending')} จาก {items.length} รายการ อย่าปิดหน้านี้</span><button className="btn" onClick={() => { stop.current = true }}>หยุด</button></div>}
          {!running && left > 0 && (
            <section className="panel panel-pad space-y-3 !border-attention" role="alert">
              <div>
                <h2 className="section-title text-attention">{pause === 'token' ? 'หยุดส่งชั่วคราว token หมดอายุ' : pause === 'fails' ? 'หยุดส่งชั่วคราว ปลายทางมีปัญหา' : 'หยุดส่งไว้'}</h2>
                <p className="mt-1 text-[13px] text-ink num">{pause === 'token' ? 'วาง token ใหม่แล้วส่งต่อได้เลย ' : pause === 'fails' ? 'ดูสาเหตุในตารางก่อนส่งต่อ ' : ''}เหลือ {left} รายการ รายการที่สำเร็จแล้วจะไม่ถูกส่งซ้ำ</p>
              </div>
              <TokenField id="lms-token2" label={pause === 'token' ? 'Token ใหม่' : 'Token ของ VMP'} value={token} onChange={setToken} now={now} />
              <button className="btn-primary" disabled={!tokenOk} onClick={() => void run(items.map(i => ({ ...i })), token)}>ส่งต่ออีก {left} รายการ</button>
            </section>
          )}
          <section className="panel panel-pad">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="section-title">ผลการส่ง</h2>
              <p className="flex flex-wrap gap-x-4 text-[13px] num" data-testid="lms-count"><span className="text-ok">สำเร็จ {count('ok')}</span><span className={count('fail') ? 'text-danger' : 'text-muted'}>ไม่สำเร็จ {count('fail')}</span>{count('unknown') > 0 && <span className="text-attention">ไม่ทราบผล {count('unknown')}</span>}<span className="text-muted">รอส่ง {left + count('sending')}</span></p>
            </div>
            <div className="relative overflow-x-auto">
              <table className="w-full sm:min-w-[640px] text-[13px]">
                <thead className="bg-sunken"><tr><th scope="col" className={th}>Rider ID</th><th scope="col" className={`${th} hidden sm:table-cell`}>BU</th><th scope="col" className={th}>หลักสูตร</th><th scope="col" className={th}><span className="sr-only">จัดการ</span></th></tr></thead>
                <tbody>{groups.map(g => (
                  <tr key={`${g[0].refId}|${g[0].bu}`} className="border-b border-line">
                    <th scope="row" className={`${td} break-all text-left font-mono font-medium text-ink`}>{g[0].refId}<span className="block break-normal font-sans text-[12px] font-normal text-muted sm:hidden">{g[0].bu}</span></th>
                    <td className={`${td} hidden whitespace-nowrap sm:table-cell`}>{g[0].bu}</td>
                    <td className={td}><div className="space-y-1.5">{g.map(i => <div key={i.id} className="flex flex-wrap items-start gap-x-3 gap-y-0.5 sm:flex-nowrap"><span className="w-28 shrink-0">{i.course.id} {i.course.code}</span><span className="shrink-0"><Badge cls={STATE[i.state].cls}>{STATE[i.state].label}</Badge></span>{i.note && <span className="min-w-0 break-words text-[12.5px] text-muted">{i.note}</span>}</div>)}</div></td>
                    <td className={`${td} text-right`}>{!running && g.some(i => i.state === 'fail' || i.state === 'unknown') && <button className="btn" aria-label={`ส่ง ${g[0].refId} ใหม่`} onClick={() => void retry(g[0].refId, g[0].bu)}>ส่งใหม่</button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] text-muted">บันทึกในประวัติการใช้งานทีละรายการ พร้อมชื่อผู้ส่งและ IP ไม่มี token</p>
              <button className="btn" onClick={reset} disabled={running}>เริ่มชุดใหม่</button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  )
}

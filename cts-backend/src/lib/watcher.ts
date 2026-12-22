import prisma from './prisma.js'
import { recentTicketKeys } from './jira.js'
import { processTicket } from './playbooks.js'
import { alert } from './alerts.js'

// ══════════════════════════════════════════════════════════════
// Ticket watcher: every few minutes, pull new tickets from Jira (no Jira admin setup needed)
// and run each one through processTicket. The Jira Automation webhook is now optional —
// it only makes the comment arrive sooner.
//
//   PLAYBOOK_WATCH=off        turn the watcher off
//   PLAYBOOK_WATCH_MS=300000  how often (default 5 minutes)
//   JIRA_PROJECT_KEY=CTS      project to watch
// ══════════════════════════════════════════════════════════════

export interface WatchState { enabled: boolean; intervalMs: number; lastRunAt: string | null; /** everything created before this has been looked at */ doneUntil: string | null; lastError: string | null; lastFound: number; lastChecked: number; running: boolean }

const intervalMs = () => Math.max(process.env.NODE_ENV === 'test' ? 1000 : 60_000, Number(process.env.PLAYBOOK_WATCH_MS ?? 5 * 60_000))
const enabled = () => process.env.PLAYBOOK_WATCH !== 'off' && !!(process.env.JIRA_API_TOKEN && process.env.JIRA_BASE_URL)

let running = false
let mem: Omit<WatchState, 'enabled' | 'intervalMs' | 'running'> = { lastRunAt: null, doneUntil: null, lastError: null, lastFound: 0, lastChecked: 0 }

async function loadState() {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: 'watch.state' } })
    if (row?.value && typeof row.value === 'object') mem = { ...mem, ...(row.value as typeof mem) }
  } catch { /* table missing */ }
}
async function saveState() {
  try {
    await prisma.appSetting.upsert({ where: { key: 'watch.state' }, create: { key: 'watch.state', value: mem, updatedBy: 'watcher' }, update: { value: mem, updatedBy: 'watcher' } })
  } catch { /* best effort */ }
}

export function watchState(): WatchState {
  return { enabled: enabled(), intervalMs: intervalMs(), running, ...mem }
}

const MAX_PER_PASS = 40
const MAX_LOOKBACK_H = 72
const MAX_RETRIES = 6
const retries = new Map<string, number>()

/** Tickets whose automatic check failed in the last day (Jira or Confluence hiccup): try them again */
async function failedTickets(): Promise<string[]> {
  const rows = await prisma.ticketCheck.findMany({
    where: { decision: 'error', trigger: { in: ['watch', 'webhook'] }, checkedAt: { gte: new Date(Date.now() - 24 * 3600_000) } },
    select: { ticketKey: true }, take: 200,
  })
  return rows.map(r => r.ticketKey).filter(k => (retries.get(k) ?? 0) < MAX_RETRIES).slice(0, 20)
}

/**
 * One pass. Looks back to the last pass that finished its work (at most 72 h, first time 2 h), so tickets
 * created while Jira was down or the server was asleep are still found.
 */
export async function runWatchOnce(): Promise<WatchState> {
  if (running) return watchState()
  running = true
  try {
    if (!mem.lastRunAt) await loadState()
    const startedAt = new Date().toISOString()
    const from = mem.doneUntil ?? mem.lastRunAt // lastRunAt: state saved before v16
    const since = from ? Date.now() - new Date(from).getTime() : 2 * 3600_000
    const hours = Math.min(MAX_LOOKBACK_H, Math.max(0.25, since / 3600_000 + 0.25))
    const keys = await recentTicketKeys(process.env.JIRA_PROJECT_KEY ?? 'CTS', hours)
    const done = new Set((await prisma.ticketCheck.findMany({ where: { ticketKey: { in: keys } }, select: { ticketKey: true } })).map(c => c.ticketKey))
    const fresh = keys.filter(k => !done.has(k)).reverse() // oldest first
    const retry = await failedTickets()
    for (const k of retry) retries.set(k, (retries.get(k) ?? 0) + 1)
    if (retries.size > 1000) retries.clear()
    const todo = [...fresh.slice(0, MAX_PER_PASS), ...retry]
    for (const key of todo) {
      const r = await processTicket(key, 'watch', 'auto')
      if (r.decision === 'sent_playbook' || r.decision === 'sent_confluence') console.log(`[watch] ${key}: ${r.detail}`)
    }
    // more left than one pass handles: keep looking from the same point next time
    const doneUntil = fresh.length > MAX_PER_PASS ? from : startedAt
    mem = { lastRunAt: new Date().toISOString(), doneUntil, lastError: null, lastFound: keys.length, lastChecked: todo.length }
    await alert.report('jira', true)
  } catch (err) {
    const st = (err as { response?: { status?: number } })?.response?.status
    // doneUntil stays where it was, so the next good pass covers the whole outage
    mem = { ...mem, doneUntil: mem.doneUntil ?? mem.lastRunAt, lastRunAt: new Date().toISOString(), lastError: `ดึง ticket จาก Jira ไม่สำเร็จ${st ? ` (HTTP ${st})` : ''}` }
    console.error('[watch] failed:', (err as Error)?.message)
    await alert.report('jira', false, mem.lastError ?? 'ดึง ticket ไม่สำเร็จ', { immediate: st === 401 || st === 403 })
  } finally {
    running = false
    await saveState()
  }
  return watchState()
}

export function startTicketWatcher(): void {
  if (!enabled()) { console.log('[watch] off'); return }
  console.log(`[watch] checking new tickets every ${Math.round(intervalMs() / 60000)} min`)
  setTimeout(() => { void runWatchOnce() }, Number(process.env.PLAYBOOK_WATCH_FIRST_MS ?? 20_000)).unref?.()
  setInterval(() => { void runWatchOnce() }, intervalMs()).unref?.()
}

import { Router, type Request, type Response, type NextFunction } from 'express'
import multer from 'multer'
import { finishAudit, startAudit } from '../lib/audit.js'
import { clientIp } from '../lib/clientIp.js'
import { BU_COURSES, MAX_ROWS, REF_ID, findBu, parseRiders, templateFile, type Course } from '../lib/lmsCourses.js'
import type { AuthedRequest } from '../middleware/requireAuth.js'

// ══════════════════════════════════════════════════════════════
// อัปเดตผลอบรม LMS (Admin): tells VMP that a rider passed a course, for riders whose LMS result never synced.
// One request = one rider + one course; the page loops, so it can stop when the VMP token runs out.
// The VMP token comes with each request, is used once, and is never stored, logged or returned.
//   LMS_STATUS_URL  (default https://vmp.allnowgroup.com/api/lms-course-status-update-endpoint)
// ══════════════════════════════════════════════════════════════

const router = Router()
const URL_ = () => process.env.LMS_STATUS_URL || 'https://vmp.allnowgroup.com/api/lms-course-status-update-endpoint'
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const JWT = /^[\w-]+\.[\w-]+\.[\w-]+$/
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } })

export function buildLmsPayload(refId: string, course: Course, at: string) {
  return {
    certificate_datetime: at,
    certificate_reference_number: 'Mockup',
    certificate_url: null,
    completion_datetime: at,
    courses: { code: course.code, id: course.id, title: course.title },
    courses_id: course.id,
    enroll_datetime: at,
    exam: null,
    id: 4001,
    last_datetime: at,
    learning_progress: 100,
    learning_roadmap: [0],
    ref_id: refId,
    status: true,
  }
}

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) return false
  const d = new Date(s.replace(' ', 'T') + 'Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 19).replace('T', ' ') === s
}
function expired(token: string): boolean {
  try {
    const exp = (JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as { exp?: unknown }).exp
    return typeof exp === 'number' && exp * 1000 <= Date.now()
  } catch { return false } // not readable: let VMP decide
}
// HTTP 200 alone is not enough: a login page or {"success": false} is not a success
function refusal(body: string): string {
  if (/^\s*<(!doctype|html)/i.test(body)) return 'VMP ตอบเป็นหน้าเว็บ ไม่ใช่ผลของ API'
  try { if ((JSON.parse(body) as { success?: unknown } | null)?.success === false) return 'VMP ตอบว่าไม่สำเร็จ' } catch { /* not JSON */ }
  return ''
}

router.get('/config', (_req: Request, res: Response) => { res.json({ maxRows: MAX_ROWS, bus: BU_COURSES }) })

router.get('/template', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', 'attachment; filename="lms-riders.xlsx"')
  res.send(templateFile())
})

// Reads the file only. Nothing is stored and nothing is sent to VMP.
router.post('/parse', (req: Request, res: Response, next: NextFunction) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err) {
      res.status(400).json({ message: (err as { code?: string }).code === 'LIMIT_FILE_SIZE' ? 'ไฟล์ใหญ่เกิน 2 MB' : 'อ่านไฟล์ที่อัปโหลดไม่ได้' }); return
    }
    try {
      if (!req.file) { res.status(400).json({ message: 'ไม่พบไฟล์ในคำขอ' }); return }
      res.json({ rows: parseRiders(req.file.buffer, req.file.originalname) })
    } catch (e) { next(e) }
  })
})

router.post('/send', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const b = (req.body ?? {}) as Record<string, unknown>
    const token = str(b.token, 8000).replace(/^bearer\s+/i, '')
    const refId = str(b.refId), at = str(b.completedAt), reason = str(b.reason), batchId = str(b.batchId, 60)
    const bu = findBu(str(b.bu))
    const course = bu?.courses.find(c => c.id === b.courseId)
    const bad = !JWT.test(token) ? 'token ของ VMP ไม่ถูกรูปแบบ' : !REF_ID.test(refId) ? 'Rider ID ไม่ถูกต้อง'
      : !bu ? 'ไม่รู้จัก BU นี้' : !course ? 'หลักสูตรไม่ตรงกับ BU' : !validDate(at) ? 'วันเวลาไม่ถูกต้อง' : ''
    if (bad || !bu || !course) { res.status(400).json({ message: bad }); return }
    // An expired token is answered with 200 + tokenExpired, never 401: a 401 would sign the user out of CTS
    if (expired(token)) { res.json({ ok: false, tokenExpired: true, status: 0, ms: 0, response: '' }); return }

    const payload = buildLmsPayload(refId, course, at)
    const ip = clientIp(req)
    const what = `Rider ${refId}, ${bu.bu}, หลักสูตร ${course.id} ${course.code} จาก IP ${ip}${reason ? ` · ${reason}` : ''}`
    const base = { ip, userAgent: String(req.get('user-agent') ?? '').slice(0, 300), batchId, reason, url: URL_() }
    const sent = `ส่ง:\n${JSON.stringify(payload, null, 2)}`
    // The log comes first: nothing is sent unless who / where / what is already recorded.
    let auditId: string
    try {
      auditId = await startAudit((req as AuthedRequest).user, {
        action: 'lms.status.send', success: false, summary: `เริ่มส่งผลอบรม LMS: ${what}`,
        details: { ...base, text: `${sent}\n\nยังไม่ทราบผล (ระบบหยุดก่อนได้คำตอบ ให้ตรวจที่ VMP)` },
      })
    } catch (e) {
      console.error('[lms-status] could not write the audit log, nothing was sent:', (e as Error)?.message)
      res.status(503).json({ message: 'บันทึกประวัติการใช้งานไม่ได้ จึงยังไม่ได้ส่งข้อมูล ลองใหม่อีกครั้ง' }); return
    }

    const started = Date.now()
    let status = 0, body = '', error = '', unknown = false
    try {
      const r = await fetch(URL_(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
        redirect: 'manual', // a redirect to a login page must not count as a success
        signal: AbortSignal.timeout(20_000),
      })
      status = r.status
      body = (await r.text()).split(token).join('[token]').slice(0, 2000)
      error = status >= 200 && status < 300 ? refusal(body) : ''
    } catch (e) {
      unknown = true // it may have arrived: the person must check VMP before sending again
      error = (e as Error)?.name === 'TimeoutError' ? 'VMP ไม่ตอบภายใน 20 วินาที' : 'การเชื่อมต่อกับ VMP ขาด'
    }
    const ok = !error && status >= 200 && status < 300
    const tokenExpired = status === 401
    const ms = Date.now() - started
    await finishAudit(auditId, {
      summary: `${ok ? 'ส่ง' : 'ส่งไม่สำเร็จ'} ผลอบรม LMS: ${what}${status ? ` · HTTP ${status}` : ''}`,
      success: ok,
      details: { ...base, status, ms, error: error || undefined, text: `${sent}\n\nตอบกลับ (HTTP ${status || '-'}):\n${body || error}` },
    })
    res.json({ ok, tokenExpired, unknown, status, ms, response: body, error: error || undefined })
  } catch (err) { next(err) }
})

export default router

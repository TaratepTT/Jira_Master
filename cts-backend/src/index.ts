import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import compression from 'compression'
import rateLimit from 'express-rate-limit'

import authRouter    from './routes/auth.js'
import adminRouter   from './routes/admin.js'
import insightsRouter from './routes/insights.js'
import compareRouter  from './routes/compare.js'
import uploadRouter  from './routes/upload.js'
import reportsRouter from './routes/reports.js'
import exportRouter  from './routes/export.js'
import healthRouter  from './routes/health.js'
import jiraRouter    from './routes/jira.js'
import jiraOAuthRouter from './routes/jiraOAuth.js'
import viewsRouter from './routes/views.js'
import settingsRouter from './routes/settings.js'
import playbooksRouter from './routes/playbooks.js'
import hooksRouter from './routes/hooks.js'
import { startTicketWatcher } from './lib/watcher.js'
import orderStatusRouter from './routes/orderStatus.js'
import lmsStatusRouter from './routes/lmsStatus.js'
import systemRouter from './routes/system.js'
import { startKeepAwake, startTokenReminder } from './lib/system.js'
import { startBackupSchedule } from './lib/backup.js'
import { realClientIp } from './lib/clientIp.js'
import { errorHandler } from './middleware/errorHandler.js'
import { requireAuth, requireRole } from './middleware/requireAuth.js'
import { withUserJira } from './middleware/jiraUser.js'

// ── App ───────────────────────────────────────────────────────
const app = express()
const PORT = Number(process.env.PORT ?? 4000)

// Render (and most hosts) sit behind a reverse proxy — needed so rate limiting
// sees the real client IP instead of the proxy's.
app.set('trust proxy', 1)
app.use(realClientIp) // before the access log and the rate limits, which both use req.ip

// ── Security & logging ────────────────────────────────────────
app.use(helmet())
// gzip JSON responses (ticket lists with long Root Cause / Resolution text shrink a lot)
app.use(compression())
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'))

// ── CORS ──────────────────────────────────────────────────────
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())

const corsOptions: cors.CorsOptions = {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true)
    if (ALLOWED_ORIGINS.includes(origin)) return cb(null, true)
    cb(new Error(`CORS: origin ${origin} not allowed`))
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}

app.options('*', cors(corsOptions))
app.use(cors(corsOptions))

// ── Body parsers ──────────────────────────────────────────────
// "Confirm sync" posts every selected ticket (incl. long Root Cause / Resolution text)
// in one request, which can be many MB — far above the 1 MB default. Give ONLY that
// route a bigger limit, and check login + role BEFORE reading the body so an
// anonymous / read-only client can't make the server buffer huge payloads. (Must come before the
// global parser below, which skips bodies that were already parsed.)
app.use('/api/jira/confirm', requireAuth, requireRole('editor', 'admin'), express.json({ limit: '25mb' }))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))

// ── Rate limiting ─────────────────────────────────────────────
// Login: strict, to stop password guessing. Only FAILED attempts count, so a team
// sharing one office IP is not locked out by each other's successful logins.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'พยายามเข้าสู่ระบบมากเกินไป กรุณารอ 15 นาทีแล้วลองใหม่' },
})
// Everything else under /api: generous, just a safety net against runaway clients.
// Default 600/min per IP (a whole office often shares one IP); override with API_RATE_LIMIT_PER_MIN.
const API_LIMIT = Number.parseInt(process.env.API_RATE_LIMIT_PER_MIN ?? '', 10) || 600
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: API_LIMIT,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS' || req.path === '/health',
  message: { message: 'มีการเรียกใช้งานถี่เกินไป กรุณารอสักครู่' },
})
// Sign-up: cap account-request spam (every attempt counts).
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'สมัครสมาชิกบ่อยเกินไป กรุณาลองใหม่ภายหลัง' },
})
// AI runs cost money: cap how often one IP can trigger them (reading the cached result is free).
const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => req.method !== 'POST',
  message: { message: 'สั่งให้ AI สรุปบ่อยเกินไป กรุณาลองใหม่ภายหลัง' },
})
app.use('/api', apiLimiter)
app.use('/api/insights', aiLimiter)
app.use('/api/auth/login', loginLimiter)
app.use('/api/auth/change-password', loginLimiter) // stops password guessing with a stolen token
app.use('/api/auth/register', registerLimiter)

// ── Public routes (no auth required) ────────────────────────────
app.use('/api/health', healthRouter)
app.use('/api/auth',   authRouter)
app.use('/api/hooks',  hooksRouter) // optional Jira Automation webhook, guarded by X-CTS-Secret

// ── Protected routes (auth required) ────────────────────────────
// viewer = read-only · editor = sync/edit/comment/upload · admin = + delete reports & manage users
// (routes inside reports.ts add finer checks: edit/comment need editor, delete needs admin)
app.use('/api/upload',  requireAuth, requireRole('editor', 'admin'), uploadRouter)
// withUserJira: Jira calls run as the user's own Atlassian account when they connected one
// ("บัญชีของฉัน" → เชื่อมบัญชี Jira), otherwise as the shared API token.
app.use('/api/reports', requireAuth, withUserJira, reportsRouter)
app.use('/api/export',  requireAuth, exportRouter)
app.use('/api/compare', requireAuth, compareRouter)
app.use('/api/jira',    requireAuth, requireRole('editor', 'admin'), withUserJira, jiraRouter)
app.use('/api/jira-oauth', requireAuth, jiraOAuthRouter)
app.use('/api/views', requireAuth, viewsRouter)
app.use('/api/settings', requireAuth, settingsRouter)
app.use('/api/playbooks', requireAuth, withUserJira, playbooksRouter)
app.use('/api/order-status', requireAuth, orderStatusRouter) // any signed-in user; every send is audited with the caller's IP
app.use('/api/lms-status', requireAuth, requireRole('admin'), lmsStatusRouter) // sends training results to VMP; audited per rider and course
app.use('/api/admin/system', requireAuth, requireRole('admin'), systemRouter)
app.use('/api/admin',   requireAuth, requireRole('admin'), adminRouter)
app.use('/api/insights', requireAuth, insightsRouter) // GET = any user, POST = editor/admin (checked inside)

// ── 404 ───────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ message: 'Route not found' })
})

// ── Error handler (must be last) ──────────────────────────────
app.use(errorHandler)

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[server] running on http://localhost:${PORT}`)
  console.log(`[server] allowed origins: ${ALLOWED_ORIGINS.join(', ')}`)
  console.log(`[server] env: ${process.env.NODE_ENV ?? 'development'}`)
  startTicketWatcher()
  startKeepAwake()
  startBackupSchedule()
  startTokenReminder()
})

export default app

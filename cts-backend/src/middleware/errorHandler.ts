import { Request, Response, NextFunction } from 'express'
import multer from 'multer'
import { describeError, isHttpError } from '../lib/safeError.js'

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  // never log the raw object: errors from Jira / Confluence calls contain the API token
  console.error('[error]', describeError(err))
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') { res.status(400).json({ message: 'ไฟล์ใหญ่เกิน 20 MB' }); return }
    res.status(400).json({ message: err.message }); return
  }
  if (isHttpError(err)) {
    const st = (err as { response?: { status?: number } }).response?.status
    res.status(502).json({ message: `เรียก Jira ไม่สำเร็จ${st ? ` (HTTP ${st})` : ''} ลองใหม่อีกครั้ง` }); return
  }
  // Prisma errors describe the database; keep that in the server log only
  if (err instanceof Error && err.constructor.name.startsWith('Prisma')) { res.status(500).json({ message: 'ฐานข้อมูลมีปัญหา ลองใหม่อีกครั้ง' }); return }
  if (err instanceof Error) {
    const st = (err as { status?: number }).status
    res.status(st && st >= 400 && st < 600 ? st : 400).json({ message: err.message }); return
  }
  res.status(500).json({ message: 'Internal server error' })
}

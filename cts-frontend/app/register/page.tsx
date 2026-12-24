'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth/AuthContext'
import AuthFrame from '@/components/auth/AuthFrame'

const inputCls =
  'field py-2.5 text-[14px]'

export default function RegisterPage() {
  const { register } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    // Same rules as the server, so the user gets instant feedback.
    if (password.length < 8) return setError('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร')
    if (new TextEncoder().encode(password).length > 72) return setError('รหัสผ่านยาวเกินไป (ไม่เกิน 72 ไบต์ ภาษาไทยได้ประมาณ 24 ตัวอักษร)')
    if (password !== confirm) return setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน')

    setLoading(true)
    const result = await register(email, name, password)
    setLoading(false)
    if (result.ok) setDone(result.message)
    else setError(result.message)
  }

  return (
    <AuthFrame title="ขอสร้างบัญชี" note="ผู้ดูแลระบบจะอนุมัติก่อนใช้งานได้">

        {done ? (
          <div className="space-y-4">
            <p className="text-[14px] text-ink">{done}</p>
            <Link href="/login" className="btn-primary">
              กลับไปหน้าเข้าสู่ระบบ
            </Link>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-name" className="text-[13px] font-medium text-ink">ชื่อ-นามสกุล</label>
                <input id="reg-name" type="text" value={name} onChange={e => setName(e.target.value)} required autoFocus maxLength={80} className={inputCls} placeholder="ชื่อที่ใช้แสดงในระบบ" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="text-[13px] font-medium text-ink">อีเมล</label>
                <input id="reg-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required className={inputCls} placeholder="you@allnow.co.th" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-pw" className="text-[13px] font-medium text-ink">รหัสผ่าน</label>
                <input id="reg-pw" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" className={inputCls} placeholder="อย่างน้อย 8 ตัวอักษร" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-pw2" className="text-[13px] font-medium text-ink">ยืนยันรหัสผ่าน</label>
                <input id="reg-pw2" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required autoComplete="new-password" className={inputCls} placeholder="กรอกรหัสผ่านอีกครั้ง" />
              </div>

              {error && (
                <div role="alert" className="rounded bg-danger-soft border border-line px-3 py-2">
                  <p className="text-xs text-danger">{error}</p>
                </div>
              )}

              <button type="submit" disabled={loading} aria-busy={loading} className="btn-primary w-full py-2.5 text-[14px]">
                {loading ? 'กำลังส่งคำขอ...' : 'ส่งคำขอ'}
              </button>
            </form>

            <p className="mt-5 text-[14px] text-muted">
              มีบัญชีแล้ว?{' '}
              <Link href="/login" className="link font-medium">เข้าสู่ระบบ</Link>
            </p>
          </>
        )}
    </AuthFrame>
  )
}

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth/AuthContext'
import AuthFrame from '@/components/auth/AuthFrame'

export default function LoginPage() {
  const { login } = useAuth()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    const result = await login(identifier, password)
    if (!result.ok) setError(result.message ?? 'Login ไม่สำเร็จ')
    setLoading(false)
  }

  return (
    <AuthFrame title="เข้าสู่ระบบ" note="รายงาน ticket ของทีม Tech Support จาก Jira">

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-id" className="text-[13px] font-medium text-ink">อีเมล หรือ Username</label>
            <input
              id="login-id" type="text" autoComplete="username"
              value={identifier}
              onChange={e => setIdentifier(e.target.value)}
              required
              autoFocus
              className="field py-2.5 text-[14px]"
              placeholder="you@allnow.co.th"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-pw" className="text-[13px] font-medium text-ink">รหัสผ่าน</label>
            <input
              id="login-pw" type="password" autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              className="field py-2.5 text-[14px]"
              
            />
          </div>

          {error && (
            <div role="alert" className="rounded border border-line bg-danger-soft px-3 py-2">
              <p className="text-[13px] text-danger">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="btn-primary w-full py-2.5 text-[14px]"
          >
            {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        <p className="mt-5 text-[14px] text-muted">
          ยังไม่มีบัญชี?{' '}
          <Link href="/register" className="link font-medium">ขอสร้างบัญชี</Link>
        </p>
    </AuthFrame>
  )
}

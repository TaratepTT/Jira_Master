'use client'

import Link from 'next/link'

interface Props {
  reportId: string
  totalTickets: number
  onReset: () => void
}

export default function UploadSuccess({ reportId, totalTickets, onReset }: Props) {
  return (
    <div className="panel space-y-4 border-l-4 border-l-[var(--sign-green)] px-5 py-5">
      <p className="section-title">อัปโหลดแล้ว {totalTickets} ticket</p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link
          href={`/dashboard/${reportId}`}
          className="btn-primary"
        >
          ดู Dashboard
        </Link>
        <button
          onClick={onReset}
          className="btn"
        >
          อัปโหลดไฟล์ใหม่
        </button>
      </div>
    </div>
  )
}

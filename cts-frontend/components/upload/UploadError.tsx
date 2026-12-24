'use client'

interface Props {
  message: string
  onRetry: () => void
}

export default function UploadError({ message, onRetry }: Props) {
  return (
    <div role="alert" className="panel space-y-4 border-l-4 border-l-[var(--sign-red)] px-5 py-4">
      <div className="flex gap-3">
        <div className="flex-shrink-0">
          <svg className="h-5 w-5 text-danger mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-danger">อัปโหลดไม่สำเร็จ</p>
          <p className="text-sm text-danger">{message}</p>
        </div>
      </div>
      <button
        onClick={onRetry}
        className="btn"
      >
        ลองใหม่
      </button>
    </div>
  )
}

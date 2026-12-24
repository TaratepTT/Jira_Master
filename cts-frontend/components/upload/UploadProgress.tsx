'use client'

import { TripBar } from '@/components/ui/Loading'
import Spinner from '@/components/ui/Spinner'

interface Props {
  fileName: string
  progress: number
  state: 'parsing' | 'uploading'
}

export default function UploadProgress({ fileName, progress, state }: Props) {
  return (
    <div className="rounded-lg border border-line bg-surface px-6 py-8 space-y-5">
      {/* File row */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-accent-soft">
          <svg className="h-5 w-5 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{fileName}</p>
          <p className="text-xs text-faint">
            {state === 'parsing' ? 'อ่านไฟล์...' : `อัปโหลด ${progress}%`}
          </p>
        </div>
        {state === 'parsing' && <Spinner />}
      </div>

      {state === 'uploading' && <TripBar percent={progress} label="อัปโหลดแล้ว" />}
    </div>
  )
}

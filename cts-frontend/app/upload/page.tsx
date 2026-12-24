'use client'

import { useState, useEffect, useCallback, DragEvent, ChangeEvent } from 'react'
import Link from 'next/link'

import ReportNameInput from '@/components/upload/ReportNameInput'
import UploadProgress from '@/components/upload/UploadProgress'
import UploadSuccess from '@/components/upload/UploadSuccess'
import UploadError from '@/components/upload/UploadError'
import { uploadReport } from '@/lib/api'
import type { UploadStatus } from '@/types/ticket'
import AppShell, { PageHeader } from '@/components/layout/AppShell'

// ── helpers ──────────────────────────────────────────────────
function defaultReportName() {
  return `CTS Report ${new Date().toLocaleDateString('th-TH', {
    day: 'numeric', month: 'long', year: 'numeric',
  })}`
}

const ACCEPTED_EXT = ['.csv', '.xlsx', '.xls']
const ACCEPT_MIME =
  'text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel'

function validateFile(file: File): string | null {
  const ext = '.' + (file.name.split('.').pop() ?? '').toLowerCase()
  if (!ACCEPTED_EXT.includes(ext)) return `ไฟล์ ${ext} ไม่รองรับ ใช้ .csv, .xlsx หรือ .xls`
  if (file.size > 20 * 1024 * 1024) return 'ไฟล์ใหญ่เกิน 20 MB'
  return null
}

// ── Upload Zone ───────────────────────────────────────────────
interface ZoneProps {
  isDragging: boolean
  onDragOver: (e: DragEvent) => void
  onDragLeave: () => void
  onDrop: (e: DragEvent) => void
  onChange: (e: ChangeEvent<HTMLInputElement>) => void
}

// The whole box is the label of a real file field, so mouse, keyboard and screen reader all reach the same control.
function UploadZone({ isDragging, onDragOver, onDragLeave, onDrop, onChange }: ZoneProps) {
  return (
    <div>
      <label
        onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}
        className={`flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 rounded border-2 border-dashed px-6 py-12 transition-colors focus-within:border-solid focus-within:border-accent ${isDragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface hover:border-accent'}`}
      >
        <input type="file" accept={ACCEPT_MIME} className="sr-only" onChange={onChange} />
        <span className="btn-primary">เลือกไฟล์</span>
        <span className="text-[15px] text-ink">{isDragging ? 'ปล่อยไฟล์ตรงนี้ได้เลย' : 'หรือลากไฟล์มาวางในกรอบนี้'}</span>
        <span className="w-full text-[13px] text-muted">.csv, .xlsx หรือ .xls ไม่เกิน 20 MB</span>
      </label>
      <p className="mt-3 text-[13px] text-muted">ไฟล์ต้องมีคอลัมน์ Issue Key, System, Status, Business Unit, Type of Issue และ Recurring Issue Category</p>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────
export default function UploadPage() {
  const [status, setStatus] = useState<UploadStatus>({ state: 'idle' })
  const [reportName, setReportName] = useState(defaultReportName)
  const [pendingFile, setPendingFile] = useState<File | null>(null)

  const isBusy = status.state === 'parsing' || status.state === 'uploading'
  const isSuccess = status.state === 'success'
  const isDragging = status.state === 'dragging'

  // Kick off upload when file is ready
  useEffect(() => {
    if (status.state !== 'parsing' || !pendingFile) return
    const run = async () => {
      try {
        setStatus({ state: 'uploading', fileName: pendingFile.name, progress: 0 })
        const result = await uploadReport(pendingFile, reportName, (pct) =>
          setStatus((prev) =>
            prev.state === 'uploading' ? { ...prev, progress: pct } : prev
          )
        )
        setStatus({ state: 'success', reportId: result.reportId, totalTickets: result.totalTickets })
        setPendingFile(null)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'เชื่อมต่อ server ไม่ได้ ลองใหม่อีกครั้ง'
        setStatus({ state: 'error', message: msg })
      }
    }
    run()
  }, [status.state, pendingFile, reportName])

  const handleFile = useCallback((file: File) => {
    const err = validateFile(file)
    if (err) { setStatus({ state: 'error', message: err }); return }
    setPendingFile(file)
    setStatus({ state: 'parsing', fileName: file.name })
  }, [])

  const onDragOver = useCallback((e: DragEvent) => {
    e.preventDefault()
    if (!isBusy && !isSuccess) setStatus({ state: 'dragging' })
  }, [isBusy, isSuccess])

  const onDragLeave = useCallback(() => {
    if (status.state === 'dragging') setStatus({ state: 'idle' })
  }, [status.state])

  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
    else setStatus({ state: 'idle' })
  }, [handleFile])

  const onChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
    e.target.value = ''
  }, [handleFile])

  const reset = () => {
    setStatus({ state: 'idle' })
    setPendingFile(null)
    setReportName(defaultReportName())
  }

  const showZone = !isBusy && !isSuccess

  return (
    <AppShell width="narrow">
      <PageHeader title="นำเข้าจากไฟล์" description="ใช้เมื่อดึงจาก Jira ตรงๆ ไม่ได้" />
      <div className="space-y-6">
        <div>
          {/* Left column */}
          <div className="space-y-5">
            {!isSuccess && (
              <ReportNameInput value={reportName} onChange={setReportName} disabled={isBusy} />
            )}

            {status.state === 'error' && (
              <UploadError message={status.message} onRetry={reset} />
            )}

            {(status.state === 'parsing' || status.state === 'uploading') && (
              <UploadProgress
                fileName={'fileName' in status ? status.fileName : ''}
                progress={status.state === 'uploading' ? status.progress : 0}
                state={status.state}
              />
            )}

            {isSuccess && (
              <UploadSuccess
                reportId={status.reportId}
                totalTickets={status.totalTickets}
                onReset={reset}
              />
            )}

            {showZone && (
              <UploadZone
                isDragging={isDragging}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                onChange={onChange}
              />
            )}
          </div>

        </div>
      </div>
    </AppShell>
  )
}

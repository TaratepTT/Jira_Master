'use client'

import { useEffect, useState, type ReactNode } from 'react'

/** A section with a title. On a phone it starts folded, so a long page stays short; on wider screens it starts open. */
export default function Fold({ title, children }: { title: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  useEffect(() => { if (window.matchMedia('(max-width: 639px)').matches) setOpen(false) }, [])
  return (
    <details open={open} onToggle={e => setOpen((e.target as HTMLDetailsElement).open)} className="group">
      <summary className="mb-3 flex min-h-[32px] cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <svg className="h-3 w-3 shrink-0 text-muted transition-transform group-open:rotate-90" viewBox="0 0 12 12" fill="currentColor" aria-hidden><path d="M3 1l7 5-7 5z" /></svg>
        <h2 className="section-title">{title}</h2>
      </summary>
      {children}
    </details>
  )
}

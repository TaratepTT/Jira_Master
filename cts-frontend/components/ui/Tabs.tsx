'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

// Underlined tab row (WAI-ARIA tabs: arrow keys move between tabs). The panels are rendered by the
// caller; give each panel id={`${idPrefix}-panel-${tab.id}`} role="tabpanel".
export interface TabDef { id: string; label: ReactNode; count?: number | null; tone?: 'attention' | 'danger' }

export default function Tabs({
  tabs, active, onChange, idPrefix, sticky = false, className = '',
}: {
  tabs: TabDef[]
  active: string
  onChange: (id: string) => void
  idPrefix: string
  sticky?: boolean
  className?: string
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  // one marker slides under the chosen tab
  const [mark, setMark] = useState<{ x: number; w: number } | null>(null)
  const sizes = tabs.map(t => `${t.id}${t.count ?? ''}`).join()
  useEffect(() => {
    const place = () => { const b = refs.current[active]; if (b) setMark({ x: b.offsetLeft + 8, w: b.offsetWidth - 16 }) }
    place(); window.addEventListener('resize', place); void document.fonts?.ready.then(place)
    return () => window.removeEventListener('resize', place)
  }, [active, sizes])
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : n ? (i + n + tabs.length) % tabs.length : -1
    if (to < 0) return
    e.preventDefault()
    onChange(tabs[to].id)
    refs.current[tabs[to].id]?.focus()
  }
  return (
    <div className={`${sticky ? 'sticky top-12 z-20 lg:top-0' : ''} -mx-4 border-b border-line bg-paper px-4 sm:-mx-8 sm:px-8 ${className}`}>
      <div role="tablist" className="relative -mb-px flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t, i) => {
          const on = t.id === active
          return (
            <button
              key={t.id}
              ref={el => { refs.current[t.id] = el }}
              role="tab"
              type="button"
              id={`${idPrefix}-tab-${t.id}`}
              aria-selected={on}
              aria-controls={`${idPrefix}-panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.id)}
              onKeyDown={e => onKey(e, i)}
              className={`relative flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-[14px] font-semibold transition-colors ${
                on ? 'text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {t.label}
              {t.count != null && (
                <span className={`rounded-full px-1.5 text-[11.5px] num ${
                  t.tone === 'danger' ? 'bg-danger-soft text-danger' : t.tone === 'attention' ? 'bg-attention-soft text-attention' : 'bg-sunken text-muted'
                }`}>{t.count}</span>
              )}
            </button>
          )
        })}
        {mark && <span className="absolute bottom-0 left-0 h-1 bg-[var(--signal)] transition-[transform,width] duration-300 ease-out" style={{ width: mark.w, transform: `translateX(${mark.x}px)` }} aria-hidden />}
      </div>
    </div>
  )
}

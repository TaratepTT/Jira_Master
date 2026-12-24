'use client'

import { useEffect, useState } from 'react'

// A number whose digits roll to their new value, also on first show. Screen readers get the plain value.
export default function Roll({ value, className = '' }: { value: number | string; className?: string }) {
  const text = typeof value === 'number' ? value.toLocaleString() : value
  const [on, setOn] = useState(false)
  useEffect(() => { const f = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(f) }, [])
  const chars = text.split('')
  return (
    <span className={`roll ${className}`}>
      <span className="sr-only">{text}</span>
      {chars.map((ch, i) => /\d/.test(ch)
        ? <span key={chars.length - i} className="roll-d" aria-hidden><span style={{ transform: `translateY(${on ? -Number(ch) * 1.2 : 0}em)`, transitionDelay: `${i * 60}ms` }}>{'0\n1\n2\n3\n4\n5\n6\n7\n8\n9'}</span></span>
        : <span key={chars.length - i} aria-hidden>{ch}</span>)}
    </span>
  )
}

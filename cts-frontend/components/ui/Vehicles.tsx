import type { CSSProperties } from 'react'

// The fleet. Colours come from --v-* in globals.css; wheels and body move by CSS (.v-wh, .v-bob).
// `idle` = standing still. A caller can repaint a bike with --v-box / --v-jac (its BU line colour).
interface Props { className?: string; style?: CSSProperties; idle?: boolean }

export function Truck({ className = '', style, idle }: Props) {
  return (
    <svg viewBox="0 0 132 66" className={`${idle ? 'v-idle ' : ''}${className}`} style={style} aria-hidden>
      <path d="M118 40L132 30V60L118 48Z" fill="#ffe9a8" style={{ opacity: 'var(--v-beam)' }} />
      <g className="v-bob">
        <rect x="2" y="8" width="76" height="42" rx="3" fill="var(--v-body)" stroke="var(--v-line)" strokeWidth="2.5" />
        <path d="M3 38H77" stroke="#0b4f9e" strokeWidth="8" /><path d="M20 9V32M40 9V32M60 9V32" stroke="#c3c8cd" strokeWidth="2" />
        <path d="M80 20H100C104 20 106 22 108 25L117 38V50H80Z" fill="#ffd02b" stroke="var(--v-line)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M88 26H99C101 26 102 27 103 28L109 37H88Z" fill="#16181b" /><rect x="112" y="41" width="5" height="5" fill="#fff" />
      </g>
      {[24, 98].map(x => <g key={x} className="v-wh"><circle cx={x} cy="53" r="10" fill="var(--v-tyre)" /><circle cx={x} cy="53" r="4.5" fill="#d3d7da" /><path d={`M${x} 45V61M${x - 8} 53H${x + 8}`} stroke="#d3d7da" strokeWidth="1.6" /></g>)}
    </svg>
  )
}

export function Bike({ className = '', style, idle }: Props) {
  return (
    <svg viewBox="0 0 92 72" className={`${idle ? 'v-idle ' : ''}${className}`} style={style} aria-hidden>
      <path d="M76 34L92 26V52L76 42Z" fill="#ffe9a8" style={{ opacity: 'var(--v-beam)' }} />
      <g className="v-bob">
        <rect x="3" y="18" width="27" height="25" rx="3" fill="var(--v-box)" stroke="var(--v-line)" strokeWidth="2.5" /><path d="M3 27H30" stroke="var(--v-line)" strokeWidth="2" />
        <path d="M18 59L25 47H50L58 55H64L70 34" fill="none" stroke="var(--v-line)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" /><path d="M66 32H76" stroke="var(--v-line)" strokeWidth="4" strokeLinecap="round" />
        <path d="M40 45L43 24C44 20 52 20 53 25L52 45Z" fill="var(--v-jac)" /><path d="M50 27L66 34" stroke="var(--v-jac)" strokeWidth="6" strokeLinecap="round" />
        <path d="M44 45H56L58 56" fill="none" stroke="#7b838b" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="50" cy="12" r="9.5" fill="#ffd02b" stroke="var(--v-line)" strokeWidth="2.5" /><path d="M51 9H59V14H51Z" fill="#16181b" />
      </g>
      {[17, 74].map(x => <g key={x} className="v-wh"><circle cx={x} cy="60" r="9.5" fill="none" stroke="var(--v-tyre)" strokeWidth="5" /><path d={`M${x} 52V68M${x - 8} 60H${x + 8}`} stroke="#979ea5" strokeWidth="1.6" /></g>)}
    </svg>
  )
}

/** Seen from above, driving down the page. A plain <g>, so it also works inside another drawing. */
export function TruckTop() {
  return (
    <g>
      <rect x="1" y="21" width="20" height="12" rx="4" fill="#ffd02b" stroke="#16181b" strokeWidth="2" />
      <path d="M4 26H18L16.5 30H5.5Z" fill="#16181b" />
      <rect x="1" y="1" width="20" height="20" rx="2" fill="#fff" stroke="#16181b" strokeWidth="2" />
      <path d="M6.5 4V18M11 4V18M15.5 4V18" stroke="#c3c8cd" strokeWidth="1.5" />
    </g>
  )
}

export function Pin({ className = '', style }: Props) {
  return (
    <svg viewBox="0 0 26 34" width={style?.width} height={style?.height} className={className} style={style} aria-hidden>
      <path d="M13 33C13 33 25 21 25 13A12 12 0 0 0 1 13C1 21 13 33 13 33Z" fill="currentColor" stroke="var(--surface)" strokeWidth="1.5" />
      <circle cx="13" cy="13" r="4.8" fill="var(--surface)" />
    </svg>
  )
}

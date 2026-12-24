// A station on a line: the app's mark
export default function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className="shrink-0">
      <rect width="28" height="28" rx="4" fill="#0b2a32" />
      <path d="M0 21h7c6 0 8-14 14-14h7" fill="none" stroke="#ffc247" strokeWidth="4" />
      <circle cx="14" cy="14" r="5" fill="#eef5f0" stroke="#ffc247" strokeWidth="3" />
    </svg>
  )
}

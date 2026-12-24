// A delivery truck on a blue road sign: the app's mark
export default function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden className="shrink-0">
      <rect width="30" height="30" rx="5" fill="#0b4f9e" /><rect x="1.8" y="1.8" width="26.4" height="26.4" rx="3.6" fill="none" stroke="#fff" strokeWidth="1.4" />
      <path d="M5.5 9.5h11v9.5h-11zM17.6 12h3.7l3.2 3.7V19h-6.9z" fill="#fff" />
      <circle cx="10" cy="20" r="2.5" fill="#fff" stroke="#0b4f9e" strokeWidth="1.4" /><circle cx="20.6" cy="20" r="2.5" fill="#fff" stroke="#0b4f9e" strokeWidth="1.4" />
    </svg>
  )
}

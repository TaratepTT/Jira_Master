// A delivery truck on the road: the app's mark
export default function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className="shrink-0">
      <rect width="28" height="28" rx="4" fill="#0b2a32" />
      <rect x="3" y="7" width="13" height="11" rx="1" fill="#eef5f0" /><path d="M17 10h4.2l3.8 4.4V18h-8z" fill="#ffc247" /><path d="M3 14.5h13" stroke="#ffc247" strokeWidth="2" />
      <circle cx="8" cy="19" r="2.8" fill="#eef5f0" stroke="#0b2a32" strokeWidth="1.6" /><circle cx="20.5" cy="19" r="2.8" fill="#eef5f0" stroke="#0b2a32" strokeWidth="1.6" />
      <path d="M3 24.5h5M11.5 24.5h5M20 24.5h5" stroke="#5d8088" strokeWidth="1.6" />
    </svg>
  )
}

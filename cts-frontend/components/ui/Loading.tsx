import { Truck } from './Vehicles'

// Waiting, drawn as deliveries. Both fade in only after a short wait (see .late), so a quick answer never flashes
// a scene, and nothing is ever slowed down to show one.

const FAR = 'M0 150V70H120V40L190 70V40L260 70V150ZM330 150V90H470V150ZM520 150V30H590V150ZM610 150V60H760V150ZM830 150V80L920 45L1010 80V150ZM1060 150V55H1150V150Z'
const NEAR = 'M40 150V96H300V150ZM420 150V60H426V54H452V60H432V150ZM600 150V112H664V150ZM670 150V112H734V150ZM635 110V74H699V110ZM880 150V60H886V54H912V60H892V150ZM1000 150V104H1130V150Z'
const Layer = ({ d, className }: { d: string; className: string }) => (
  <svg className={`rs-layer ${className}`} viewBox="0 0 2400 150"><path d={d} /><path d={d} transform="translate(1200)" /></svg>
)

/** A whole page is on its way: a truck driving past the warehouses. */
export function RoadScene({ label }: { label: string }) {
  return (
    <div className="late" role="status">
      <div className="rs" aria-hidden>
        <Layer d={FAR} className="far" /><Layer d={NEAR} className="near" />
        <div className="rs-road"><div className="rs-lane" /></div>
        <span className="rs-wind" style={{ top: '49%', width: 60 }} /><span className="rs-wind" style={{ top: '60%', width: 90, animationDelay: '.3s' }} />
        <Truck className="rs-truck" />
      </div>
      <p className="display mt-3 text-center text-[17px] text-ink">{label}</p>
    </div>
  )
}

/** A list or table is on its way: parcels on a conveyor belt. */
export function Belt({ label = 'กำลังโหลด', className = '' }: { label?: string; className?: string }) {
  return (
    <div className={`late belt ${className}`} role="status">
      <span className="sr-only">{label}</span>
      {[[46, 34], [32, 44], [58, 28], [38, 38], [50, 46]].map(([w, h], i) => <i key={i} style={{ width: w, height: h, animationDelay: `${i * -1.2}s` }} aria-hidden />)}
      <b aria-hidden />
    </div>
  )
}

/** Real progress only: the truck stands where the work is, and leaves a parcel at every part done. */
export function TripBar({ percent, label }: { percent: number; label: string }) {
  const p = Math.max(0, Math.min(100, percent))
  return (
    <div className="trip" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)}>
      {[18, 36, 54, 72].map(x => <span key={x} className={`trip-box${p > x + 12 ? ' on' : ''}`} style={{ left: `${x}%` }} />)}
      <div className="trip-road"><div style={{ width: `${p}%` }} /></div>
      <Truck className="trip-truck" idle={p >= 100} style={{ left: `calc(${p}% - ${p * 0.92}px)` }} />
    </div>
  )
}

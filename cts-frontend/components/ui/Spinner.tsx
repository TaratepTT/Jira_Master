// A small truck driving past, for loading text. Buttons don't need this: give the button
// aria-busy={true} and globals.css draws the same truck before its label.
export default function Spinner({ className = '' }: { className?: string }) {
  return <span className={`spinner ${className}`} aria-hidden />
}

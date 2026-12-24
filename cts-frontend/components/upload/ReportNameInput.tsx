'use client'

interface Props {
  value: string
  onChange: (v: string) => void
  disabled?: boolean
}

export default function ReportNameInput({ value, onChange, disabled }: Props) {
  return (
    <div className="space-y-1">
      <label htmlFor="report-name" className="block text-sm font-medium text-ink">
        ชื่อ report
      </label>
      <input
        id="report-name"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="เช่น สัปดาห์ 14 – 20 ธ.ค. 2569"
        maxLength={100}
        className="field text-[14px] disabled:bg-sunken"
      />
    </div>
  )
}

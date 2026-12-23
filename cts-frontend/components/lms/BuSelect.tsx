'use client'

import * as Select from '@radix-ui/react-select'
import type { LmsBu } from '@/lib/api'
import { lineColor } from './types'

export default function BuSelect({ bus, value, onChange, label, placeholder = 'เลือก BU', disabled }: {
  bus: LmsBu[]; value: string | null; onChange: (bu: string) => void; label: string; placeholder?: string; disabled?: boolean
}) {
  const at = bus.findIndex(b => b.bu === value)
  return (
    <Select.Root value={value ?? ''} onValueChange={onChange} disabled={disabled}>
      <Select.Trigger className="cr-sel" aria-label={label} data-empty={value ? undefined : ''}>
        <span className="cr-dot" style={{ background: lineColor(at) }} aria-hidden />
        <Select.Value placeholder={placeholder} />
        <Select.Icon className="cr-caret"><svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M1 1l4 4 4-4" /></svg></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="cr-menu" position="popper" sideOffset={4} collisionPadding={12}>
          <Select.Viewport>
            {bus.map((b, i) => (
              <Select.Item key={b.bu} value={b.bu} className="cr-opt">
                <span className="cr-dot" style={{ background: lineColor(i) }} aria-hidden />
                <Select.ItemText>{b.bu}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

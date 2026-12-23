import type { LmsCourse, LmsImportRow } from '@/lib/api'

export type ItemState = 'wait' | 'sending' | 'ok' | 'fail' | 'unknown'
/** One request to VMP: one rider and one course */
export interface Item { id: string; rowId: number; refId: string; bu: string; course: LmsCourse; state: ItemState; note: string }
/** row = 0: typed in by hand, not from the file */
export interface Row extends LmsImportRow { id: number }

export const STATE_LABEL: Record<ItemState, string> = { wait: 'รอส่ง', sending: 'กำลังส่ง', ok: 'สำเร็จ', fail: 'ไม่สำเร็จ', unknown: 'ไม่ทราบผล' }
/** Each BU keeps its own line colour; values live in control-room.css for light and dark */
export const lineColor = (index: number) => (index < 0 ? 'var(--danger)' : `var(--cr-l${index % 7})`)

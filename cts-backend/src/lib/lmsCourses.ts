import { createRequire } from 'node:module'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'

// ══════════════════════════════════════════════════════════════
// BU -> courses a rider must pass. To add or change a BU, edit this table only: the page, the example
// file and the payload all read from it. The same id with another code/title is intended (e.g. 44).
// ══════════════════════════════════════════════════════════════
export interface Course { id: number; code: string; title: string }

const LOTUS: Course[] = [
  { id: 42, code: "Lotus's", title: '1. ก้าวแรกสู่การเป็น ALL NOW Rider บริการส่งสินค้าจากโลตัส' },
  { id: 39, code: 'ex.Lotus', title: '2. อบรม ALL NOW Rider บริการส่งสินค้าจากโลตัส' },
]
const SAMEDAY: Course[] = [
  { id: 30, code: 'SAMEDAY', title: '1. ก้าวแรกสู่การเป็น ALL NOW Rider บริการส่งพัสดุภายในวัน' },
  { id: 38, code: 'ex.ALL Now', title: '2. อบรม ALL NOW Rider บริการส่งพัสดุภายในวัน' },
]
const ALL_RIDERS: Course = { id: 44, code: 'ALL Riders', title: '1. ก้าวแรกสู่การเป็น ALL NOW Rider บริการส่งพัสดุและสินค้า' }

export const BU_COURSES: ReadonlyArray<{ bu: string; courses: Course[] }> = [
  { bu: '7-ELEVEN', courses: [{ id: 44, code: '711PDPA', title: 'ALL NOW Rider กฏหมายคุ้มครองข้อมูลส่วนบุคคล PDPA' }] },
  { bu: "LOTUS's", courses: LOTUS },
  { bu: 'LOTUS O2O', courses: LOTUS },
  { bu: 'TIKTOK', courses: SAMEDAY },
  { bu: 'AMAZE', courses: SAMEDAY },
  { bu: 'TrueCoffee', courses: [ALL_RIDERS, { id: 49, code: 'ex.ALL', title: '2. อบรม ALL NOW Rider บริการส่งพัสดุและสินค้า' }] },
  { bu: 'CP-Meiji', courses: [ALL_RIDERS] },
]

// "cp meiji", "CP-Meiji" and "Lotus’s" are the same BU as the table's spelling
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
const BY_NAME = new Map(BU_COURSES.map(b => [norm(b.bu), b]))
export const findBu = (name: string) => BY_NAME.get(norm(name)) ?? null

export const REF_ID = /^[A-Za-z0-9_-]{1,40}$/
export const MAX_ROWS = 500

export interface ImportRow { row: number; refId: string; buText: string; bu: string | null; problem: string | null }
export class ImportError extends Error { status = 422 }

const cell = (v: unknown) => (v === null || v === undefined ? '' : String(v)).replace(/[\uFEFF\u200B\u00A0]/g, ' ').trim()
const REF_HEAD = new Set(['refid', 'riderid'])
const BU_HEAD = new Set(['bu', 'businessunit'])

/** Reads ref_id and BU from .xlsx/.xls, .csv or .json. Every other column is ignored. */
export function parseRiders(buffer: Buffer, filename: string): ImportRow[] {
  const ext = /\.([a-z]+)$/i.exec(filename)?.[1]?.toLowerCase()
  let table: Array<{ row: number; cells: Record<string, string> }>
  let heads: string[]
  if (ext === 'json') {
    let j: unknown
    try { j = JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/, '')) } catch { throw new ImportError('อ่านไฟล์ JSON ไม่ได้ ตรวจรูปแบบไฟล์อีกครั้ง') }
    const list = (Array.isArray(j) ? j : [j]).map(o => (o && typeof o === 'object' ? o : {}) as Record<string, unknown>)
    table = list.map((o, i) => ({ row: i + 1, cells: Object.fromEntries(Object.entries(o).map(([k, v]) => [norm(k), cell(v)])) }))
    heads = [...new Set(table.flatMap(r => Object.keys(r.cells)))]
  } else {
    let grid: unknown[][]
    if (ext === 'csv') {
      grid = Papa.parse<string[]>(buffer.toString('utf8').replace(/^\uFEFF/, ''), { skipEmptyLines: false }).data // text stays text: "1E5" is an ID here
    } else if (ext === 'xlsx' || ext === 'xls') {
      try {
        const wb = XLSX.read(buffer, { type: 'buffer', sheetRows: MAX_ROWS * 4 })
        grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, blankrows: true, defval: '' })
      } catch { throw new ImportError('เปิดไฟล์ Excel ไม่ได้ ไฟล์อาจเสียหรือมีรหัสผ่าน') }
    } else throw new ImportError('รองรับเฉพาะไฟล์ .xlsx, .xls, .csv และ .json')
    // the heading is the first row that has a ref_id column, so a title line above it is fine
    const h = grid.slice(0, 10).findIndex(r => r.some(c => REF_HEAD.has(norm(cell(c)))))
    heads = h < 0 ? [] : grid[h].map(c => norm(cell(c)))
    table = h < 0 ? [] : grid.slice(h + 1).map((r, i) => ({ row: h + i + 2, cells: Object.fromEntries(heads.map((k, c) => [k, cell(r[c])])) }))
  }
  const refKey = heads.find(k => REF_HEAD.has(k)), buKey = heads.find(k => BU_HEAD.has(k))
  if (!refKey) throw new ImportError('ไม่พบคอลัมน์ ref_id ในไฟล์')
  const rows = table.map(({ row, cells }): ImportRow => {
    const refId = cells[refKey] ?? '', buText = buKey ? cells[buKey] ?? '' : ''
    const problem = !refId ? 'ไม่มี Rider ID' : REF_ID.test(refId) ? null : 'Rider ID มีอักขระที่ใช้ไม่ได้'
    return { row, refId: refId.slice(0, 60), buText: buText.slice(0, 60), bu: findBu(buText)?.bu ?? null, problem }
  }).filter(r => r.refId || r.buText) // wholly empty lines are not riders
  if (!rows.length) throw new ImportError('ไม่พบรายชื่อไรเดอร์ในไฟล์')
  if (rows.length > MAX_ROWS) throw new ImportError(`ไฟล์มีเกิน ${MAX_ROWS} แถว แบ่งเป็นหลายไฟล์ก่อน`)
  return rows
}

// xlsx is CommonJS, and `import * as` does not expose its zip helper
const { CFB } = createRequire(import.meta.url)('xlsx') as typeof XLSX
const BU_SHEET = 'BU ที่ใช้ได้'

// SheetJS cannot write drop-down lists, so the rule is added to sheet 1 of the finished file (an .xlsx is a zip of XML).
function withBuDropdown(file: Buffer): Buffer {
  const zip = CFB.read(file, { type: 'buffer' })
  const sheet = CFB.find(zip, '/xl/worksheets/sheet1.xml')
  if (!sheet) throw new Error('template: sheet1.xml not found')
  const xml = Buffer.from(sheet.content as Uint8Array).toString('utf8')
  const rule = `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="ไม่มี BU นี้" error="เลือก BU จากรายการในช่อง" sqref="B2:B${MAX_ROWS + 1}">`
    + `<formula1>'${BU_SHEET}'!$A$2:$A$${BU_COURSES.length + 1}</formula1></dataValidation></dataValidations>`
  const out = xml.replace('</sheetData>', `</sheetData>${rule}`) // the format wants it after the cells and before page settings
  if (out === xml) throw new Error('template: sheetData not found')
  const content = Buffer.from(out, 'utf8')
  sheet.content = content; sheet.size = content.length
  return Buffer.from(CFB.write(zip, { type: 'buffer', fileType: 'zip', compression: true }) as Uint8Array)
}

/** Example .xlsx: sheet 1 to fill in (BU is a drop-down), sheet 2 lists the BU names and feeds the drop-down. */
export function templateFile(): Buffer {
  const wb = XLSX.utils.book_new()
  const riders = XLSX.utils.aoa_to_sheet([['ref_id', 'BU']])
  riders['!cols'] = [{ wch: 18 }, { wch: 18 }]
  // text format, so Excel does not turn an ID such as 12E456 into a number
  for (let r = 1; r <= MAX_ROWS; r++) riders[XLSX.utils.encode_cell({ r, c: 0 })] = { t: 's', v: '', z: '@' }
  riders['!ref'] = `A1:B${MAX_ROWS + 1}`
  XLSX.utils.book_append_sheet(wb, riders, 'riders')
  const bus = XLSX.utils.aoa_to_sheet([['BU', 'หลักสูตรที่จะยิง'], ...BU_COURSES.map(b => [b.bu, b.courses.map(c => `${c.id} ${c.code}`).join(', ')])])
  bus['!cols'] = [{ wch: 18 }, { wch: 40 }]
  XLSX.utils.book_append_sheet(wb, bus, BU_SHEET)
  return withBuDropdown(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer)
}

// Atlassian Document Format (Jira rich text) <-> plain text.
// Reading keeps every line, list items included ("• item", "1. item"). Writing turns those lines back into
// lists, so a text that is read, edited and saved keeps its structure. Tables and images cannot be written back.

interface Node { type?: string; text?: string; content?: Node[]; attrs?: Record<string, unknown> }
const BLOCKS_INSIDE = new Set(['doc', 'blockquote', 'panel', 'expand', 'nestedExpand', 'listItem', 'taskList', 'decisionList', 'layoutSection', 'layoutColumn'])

function inline(n: Node): string {
  if (typeof n.text === 'string') return n.text
  if (n.type === 'hardBreak') return '\n'
  if (n.type === 'mention' || n.type === 'emoji' || n.type === 'status') return String(n.attrs?.text ?? n.attrs?.shortName ?? '')
  if (n.type === 'inlineCard' || n.type === 'blockCard') return String(n.attrs?.url ?? '')
  return (n.content ?? []).map(inline).join('')
}

function lines(n: Node, depth = 0): string[] {
  const kids = n.content ?? []
  if (n.type === 'bulletList' || n.type === 'orderedList') {
    const start = Number(n.attrs?.order ?? 1) || 1
    return kids.flatMap((li, i) => {
      const [first = '', ...rest] = lines(li, depth + 1)
      return [`${'  '.repeat(depth)}${n.type === 'orderedList' ? `${start + i}.` : '•'} ${first.trim()}`, ...rest]
    })
  }
  if (n.type === 'table') return kids.map(row => (row.content ?? []).map(c => lines({ ...c, type: 'doc' }).join(' ')).join(' | '))
  if (n.type && BLOCKS_INSIDE.has(n.type)) return kids.flatMap(k => lines(k, depth))
  return inline(n).split('\n')
}

export function adfToText(v: unknown): string {
  if (!v) return ''
  if (typeof v === 'string') return v
  if (typeof v !== 'object') return String(v)
  return lines({ type: 'doc', ...(v as Node) }).map(l => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

const para = (t: string): Node => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] })
const BULLET = /^\s*[•*-]\s+(.+)$/
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.+)$/

/** null for blank text: Jira clears an optional field with null and rejects an empty document */
export function textToAdf(text: string): unknown {
  if (!text.trim()) return null
  const content: Node[] = []
  for (const line of text.trim().split(/\r?\n/)) {
    const b = BULLET.exec(line), n = b ? null : NUMBER.exec(line)
    if (!b && !n) { content.push(para(line.trim())); continue }
    const type = b ? 'bulletList' : 'orderedList'
    let list = content[content.length - 1]
    if (list?.type !== type) {
      list = { type, ...(n && Number(n[1]) !== 1 ? { attrs: { order: Number(n[1]) } } : {}), content: [] }
      content.push(list)
    }
    list.content!.push({ type: 'listItem', content: [para((b ? b[1] : n![2]).trim())] })
  }
  return { type: 'doc', version: 1, content }
}

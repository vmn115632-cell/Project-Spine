const QUICK_NOTE_PREFIX = '[快速记录 '
const QUICK_NOTE_PATTERN = /^\[快速记录 ([^\]]+)\]\s*(.*)$/

export interface QuickNoteEntry {
  text: string
  recordedAt: number | null
  isLegacy: boolean
}

export function formatQuickNote(note: string, recordedAt: number): string {
  return `${QUICK_NOTE_PREFIX}${new Date(recordedAt).toISOString()}] ${note.trim()}`
}

export function parseQuickNotes(notes: string | null): QuickNoteEntry[] {
  if (!notes) return []
  return notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line): QuickNoteEntry => {
      const match = line.match(QUICK_NOTE_PATTERN)
      if (!match) return { text: line, recordedAt: null, isLegacy: true }
      const recordedAt = Date.parse(match[1]!)
      return {
        text: match[2]?.trim() || line,
        recordedAt: Number.isFinite(recordedAt) ? recordedAt : null,
        isLegacy: !Number.isFinite(recordedAt)
      }
    })
    .reverse()
}

export function formatQuickNoteTime(recordedAt: number | null, now = Date.now()): string {
  if (recordedAt === null) return '历史备注'
  const recorded = new Date(recordedAt)
  const current = new Date(now)
  const sameDay = recorded.getFullYear() === current.getFullYear()
    && recorded.getMonth() === current.getMonth()
    && recorded.getDate() === current.getDate()
  const time = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(recorded)
  if (sameDay) return `今天 ${time}`
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(recorded)
}

import { useEffect, useMemo, useState } from 'react'

import { formatQuickNoteTime, parseQuickNotes } from '../../utils/quickNotes'

interface MiniQuickNoteProps {
  nodeId: string
  notes: string | null
  disabled: boolean
  onAppend: (note: string) => Promise<boolean>
}

export function MiniQuickNote({ nodeId, notes, disabled, onAppend }: MiniQuickNoteProps): React.JSX.Element {
  const [note, setNote] = useState('')
  const [showAll, setShowAll] = useState(false)
  const entries = useMemo(() => parseQuickNotes(notes), [notes])
  const visibleEntries = showAll ? entries : entries.slice(0, 3)

  useEffect(() => {
    setNote('')
    setShowAll(false)
  }, [nodeId])

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    const value = note.trim()
    if (!value) return
    if (await onAppend(value)) setNote('')
  }

  return (
    <section className="mini-quick-section" aria-labelledby={`mini-note-title-${nodeId}`}>
      <h3 id={`mini-note-title-${nodeId}`}>快速记录</h3>
      <form className="mini-quick-note" onSubmit={(event) => void submit(event)}>
        <input aria-label="快速记录内容" value={note} disabled={disabled} maxLength={500} placeholder="记录一下…"
          onChange={(event) => setNote(event.target.value)} />
        <button type="submit" disabled={disabled || note.trim().length === 0}>记录</button>
      </form>
      <div className="mini-note-history">
        <div className="mini-note-history__heading">
          <span>最近记录</span>
          {entries.length > 3 && (
            <button type="button" disabled={disabled} aria-expanded={showAll}
              onClick={() => setShowAll((current) => !current)}>
              {showAll ? '收起' : `展开全部（${entries.length}）`}
            </button>
          )}
        </div>
        {visibleEntries.length > 0 ? (
          <ol className={`mini-note-history__list${showAll ? ' is-expanded' : ''}`}>
            {visibleEntries.map((entry, index) => (
              <li key={`${entry.recordedAt ?? 'legacy'}-${index}`}>
                <time dateTime={entry.recordedAt === null ? undefined : new Date(entry.recordedAt).toISOString()}>
                  {formatQuickNoteTime(entry.recordedAt)}
                </time>
                <p>{entry.text}</p>
              </li>
            ))}
          </ol>
        ) : <p className="mini-note-history__empty">暂无记录</p>}
      </div>
    </section>
  )
}

import { useState } from 'react'

export interface OutputDraftItem {
  key: string
  id: string | null
  title: string
}

interface OutputListProps {
  items: OutputDraftItem[]
  isEditing: boolean
  disabled?: boolean
  onChange?: (items: OutputDraftItem[]) => void
}

export function OutputList({
  items,
  isEditing,
  disabled = false,
  onChange
}: OutputListProps): React.JSX.Element {
  const [newTitle, setNewTitle] = useState('')

  if (!isEditing) {
    if (items.length === 0) {
      return <p className="node-detail__empty">暂无产出</p>
    }

    return (
      <ul className="detail-output-list">
        {items.map((item) => <li key={item.key}>{item.title}</li>)}
      </ul>
    )
  }

  const addItem = (): void => {
    const title = newTitle.trim()
    if (!title || items.length >= 50) return
    onChange?.([...items, { key: crypto.randomUUID(), id: null, title }])
    setNewTitle('')
  }

  return (
    <div className="detail-list-editor">
      {items.length === 0 && <p className="node-detail__empty">暂无产出</p>}
      <ul className="detail-output-list detail-output-list--editing">
        {items.map((item, index) => (
          <li key={item.key}>
            <input
              type="text"
              value={item.title}
              maxLength={501}
              disabled={disabled}
              aria-label={`产出 ${index + 1}`}
              onChange={(event) => onChange?.(
                items.map((entry) =>
                  entry.key === item.key ? { ...entry, title: event.target.value } : entry
                )
              )}
            />
            <button
              type="button"
              className="detail-list-editor__remove"
              disabled={disabled}
              aria-label={`删除产出 ${item.title || index + 1}`}
              onClick={() => onChange?.(items.filter((entry) => entry.key !== item.key))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="detail-list-editor__add">
        <input
          type="text"
          value={newTitle}
          maxLength={500}
          disabled={disabled || items.length >= 50}
          placeholder="新增产出"
          aria-label="新产出"
          onChange={(event) => setNewTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addItem()
            }
          }}
        />
        <button
          type="button"
          className="button button--secondary"
          disabled={disabled || !newTitle.trim() || items.length >= 50}
          onClick={addItem}
        >
          ＋ 新增产出
        </button>
      </div>
      <span className="detail-list-editor__limit">{items.length}/50</span>
    </div>
  )
}

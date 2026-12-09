import { useState } from 'react'

export interface ChecklistDraftItem {
  key: string
  id: string | null
  title: string
  isCompleted: boolean
}

interface TaskChecklistProps {
  items: ChecklistDraftItem[]
  isEditing: boolean
  disabled?: boolean
  onChange?: (items: ChecklistDraftItem[]) => void
}

export function TaskChecklist({
  items,
  isEditing,
  disabled = false,
  onChange
}: TaskChecklistProps): React.JSX.Element {
  const [newTitle, setNewTitle] = useState('')

  if (!isEditing) {
    if (items.length === 0) {
      return <p className="node-detail__empty">暂无清单任务</p>
    }

    return (
      <ul className="detail-checklist detail-checklist--readonly">
        {items.map((item) => (
          <li key={item.key} className={item.isCompleted ? 'is-completed' : ''}>
            <span className="detail-checklist__check" aria-hidden="true">
              {item.isCompleted ? '✓' : '○'}
            </span>
            <span>{item.title}</span>
          </li>
        ))}
      </ul>
    )
  }

  const updateItem = (key: string, changes: Partial<ChecklistDraftItem>): void => {
    onChange?.(items.map((item) => (item.key === key ? { ...item, ...changes } : item)))
  }

  const addItem = (): void => {
    const title = newTitle.trim()
    if (!title || items.length >= 100) return
    onChange?.([
      ...items,
      {
        key: crypto.randomUUID(),
        id: null,
        title,
        isCompleted: false
      }
    ])
    setNewTitle('')
  }

  return (
    <div className="detail-list-editor">
      {items.length === 0 && <p className="node-detail__empty">尚未添加任务</p>}
      <ul className="detail-checklist">
        {items.map((item, index) => (
          <li key={item.key}>
            <input
              type="checkbox"
              checked={item.isCompleted}
              disabled={disabled}
              aria-label={`${item.isCompleted ? '取消完成' : '完成'}任务 ${item.title || index + 1}`}
              onChange={(event) => updateItem(item.key, { isCompleted: event.target.checked })}
            />
            <input
              type="text"
              value={item.title}
              maxLength={201}
              disabled={disabled}
              aria-label={`清单任务 ${index + 1}`}
              onChange={(event) => updateItem(item.key, { title: event.target.value })}
            />
            <button
              type="button"
              className="detail-list-editor__remove"
              disabled={disabled}
              aria-label={`删除清单任务 ${item.title || index + 1}`}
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
          maxLength={200}
          disabled={disabled || items.length >= 100}
          placeholder="新增清单任务"
          aria-label="新清单任务"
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
          disabled={disabled || !newTitle.trim() || items.length >= 100}
          onClick={addItem}
        >
          ＋ 新增任务
        </button>
      </div>
      <span className="detail-list-editor__limit">{items.length}/100</span>
    </div>
  )
}

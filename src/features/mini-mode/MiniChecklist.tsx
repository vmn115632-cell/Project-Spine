import type { NodeChecklistItem } from '../../models/node'
import { MiniDoneGlyph } from './MiniIcons'

interface MiniChecklistProps {
  items: NodeChecklistItem[]
  disabled: boolean
  onToggle: (item: NodeChecklistItem) => void
}

export function MiniChecklist({ items, disabled, onToggle }: MiniChecklistProps): React.JSX.Element | null {
  if (items.length === 0) return null
  return (
    <section className="mini-quick-section" aria-labelledby="mini-checklist-title">
      <div className="mini-quick-section__heading">
        <h3 id="mini-checklist-title">任务</h3>
        <span>{items.filter((item) => item.isCompleted).length}/{items.length}</span>
      </div>
      <ul className="mini-checklist">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" disabled={disabled}
              aria-label={`${item.isCompleted ? '取消完成' : '完成'} ${item.title}`}
              onClick={() => onToggle(item)}>
              <span className={`mini-checklist__point${item.isCompleted ? ' is-done' : ''}`} aria-hidden="true">
                {item.isCompleted && <MiniDoneGlyph />}
              </span>
              <span className={item.isCompleted ? 'is-completed' : ''}>{item.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

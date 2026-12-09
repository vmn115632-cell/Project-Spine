import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

const MIN_LEFT = 40
const MAX_LEFT = 70

function clamp(value: number): number {
  return Math.min(MAX_LEFT, Math.max(MIN_LEFT, value))
}

interface ResizableWorkspaceProps {
  structure: ReactNode
  detail: ReactNode
  detailCollapsed: boolean
  initialLeftPercent?: number
  onRatioCommit?: (value: number) => void
}

export function ResizableWorkspace({
  structure,
  detail,
  detailCollapsed,
  initialLeftPercent = 60,
  onRatioCommit = () => undefined
}: ResizableWorkspaceProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const [leftPercent, setLeftPercent] = useState(() => clamp(initialLeftPercent))

  useEffect(() => setLeftPercent(clamp(initialLeftPercent)), [initialLeftPercent])

  const resizeFromPointer = (event: PointerEvent<HTMLDivElement>): number | null => {
    const bounds = containerRef.current?.getBoundingClientRect()
    if (!bounds || bounds.width === 0) return null
    const next = clamp(((event.clientX - bounds.left) / bounds.width) * 100)
    setLeftPercent(next)
    return next
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      setLeftPercent((value) => { const next = clamp(value - 2); onRatioCommit(next); return next })
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      setLeftPercent((value) => { const next = clamp(value + 2); onRatioCommit(next); return next })
    } else if (event.key === 'Home') {
      event.preventDefault()
      setLeftPercent(MIN_LEFT)
      onRatioCommit(MIN_LEFT)
    } else if (event.key === 'End') {
      event.preventDefault()
      setLeftPercent(MAX_LEFT)
      onRatioCommit(MAX_LEFT)
    }
  }

  return (
    <div ref={containerRef} className={`editor-workspace${detailCollapsed ? ' is-detail-collapsed' : ''}`}
      style={{ '--structure-width': `${leftPercent}%` } as React.CSSProperties}>
      <section className="editor-pane editor-structure-pane" aria-label="项目结构">
        {structure}
      </section>
      {!detailCollapsed && (
        <>
          <div className="workspace-resizer" role="separator" tabIndex={0}
            aria-label="调整项目结构与节点详情宽度" aria-orientation="vertical"
            aria-valuemin={MIN_LEFT} aria-valuemax={MAX_LEFT} aria-valuenow={Math.round(leftPercent)}
            onKeyDown={handleKeyDown}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              resizeFromPointer(event)
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeFromPointer(event)
            }}
            onPointerUp={(event) => {
              const next = resizeFromPointer(event)
              onRatioCommit(next ?? leftPercent)
            }}
            onDoubleClick={() => { setLeftPercent(60); onRatioCommit(60) }}>
            <span aria-hidden="true" />
          </div>
          <aside className="editor-pane editor-detail-pane" aria-label="节点详情">
            {detail}
          </aside>
        </>
      )}
    </div>
  )
}

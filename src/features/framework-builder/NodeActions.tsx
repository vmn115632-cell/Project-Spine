import { useRef } from 'react'

import type { TreeItem } from './treeModel'
import { isContainerType, nodeStatusLabel, nodeTypeLabel } from './nodePresentation'

interface NodeActionsProps {
  selected: TreeItem
  descendantCount: number
  canMoveUp: boolean
  canMoveDown: boolean
  isPending: boolean
  structureReadOnly?: boolean
  showSummary?: boolean
  onCreate: () => void
  onEdit: () => void
  onDelete: () => void
  onMove: (direction: 'UP' | 'DOWN') => void
  onSetCurrent: () => void
}

export function NodeActions({
  selected,
  descendantCount,
  canMoveUp,
  canMoveDown,
  isPending,
  structureReadOnly = false,
  showSummary = true,
  onCreate,
  onEdit,
  onDelete,
  onMove,
  onSetCurrent
}: NodeActionsProps): React.JSX.Element {
  const isProject = selected.type === 'PROJECT'
  const isCurrent = selected.status === 'IN_PROGRESS'
  const canSetCurrent =
    (selected.type === 'TASK' || selected.type === 'DECISION') &&
    selected.status !== 'COMPLETED' &&
    !isCurrent

  return (
    <section
      className="node-inspector node-action-toolbar"
      aria-labelledby={showSummary ? 'node-inspector-title' : undefined}
      aria-label={showSummary ? undefined : '节点操作'}
    >
      {showSummary && (
        <>
          <div className="node-inspector__heading">
            <p className="eyebrow">已选节点</p>
            <h2 id="node-inspector-title">{selected.title}</h2>
          </div>

          <dl className="node-inspector__meta">
            <div>
              <dt>类型</dt>
              <dd>{nodeTypeLabel[selected.type]}</dd>
            </div>
            <div>
              <dt>状态</dt>
              <dd>{nodeStatusLabel[selected.status]}</dd>
            </div>
            <div>
              <dt>后代</dt>
              <dd>{descendantCount} 个节点</dd>
            </div>
          </dl>
        </>
      )}

      {structureReadOnly ? (
        <p className="node-inspector__readonly-note">
          画布视图仅展示结构。请切换到树形视图管理节点。
        </p>
      ) : (
        <div className="node-action-group">
          <button
            type="button"
            className="node-action-button is-primary"
            disabled={!isContainerType(selected.type) || isPending}
            title={isContainerType(selected.type) ? undefined : '任务和决策不能包含子节点'}
            onClick={onCreate}
          >
            ＋ 新增
          </button>
          <button
            type="button"
            className="node-action-button"
            disabled={isProject || isPending}
            onClick={onEdit}
          >
            编辑
          </button>
        </div>
      )}

      {!isProject && (
        <>
          <button type="button" className="node-action-button is-current"
            disabled={!canSetCurrent || isPending} onClick={onSetCurrent}>▶ 设为当前</button>
          {!structureReadOnly && (
            <NodeMoreActions canMoveUp={canMoveUp} canMoveDown={canMoveDown}
              isPending={isPending} onMove={onMove} onDelete={onDelete} />
          )}
        </>
      )}

      {isPending && <p className="node-command-status" role="status">正在保存节点变更…</p>}
    </section>
  )
}

function NodeMoreActions({ canMoveUp, canMoveDown, isPending, onMove, onDelete }: {
  canMoveUp: boolean
  canMoveDown: boolean
  isPending: boolean
  onMove: (direction: 'UP' | 'DOWN') => void
  onDelete: () => void
}): React.JSX.Element {
  const menuRef = useRef<HTMLDetailsElement>(null)
  const run = (action: () => void): void => {
    action()
    if (menuRef.current) menuRef.current.open = false
  }
  return (
    <details ref={menuRef} className="node-more-actions"
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }}>
      <summary className="node-action-button">更多</summary>
      <div className="node-more-menu">
        <button type="button" disabled={!canMoveUp || isPending} onClick={() => run(() => onMove('UP'))}>↑ 上移</button>
        <button type="button" disabled={!canMoveDown || isPending} onClick={() => run(() => onMove('DOWN'))}>↓ 下移</button>
        <button type="button" className="is-danger" disabled={isPending} onClick={() => run(onDelete)}>删除节点</button>
      </div>
    </details>
  )
}

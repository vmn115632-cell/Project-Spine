import { memo } from 'react'

import type { TreeItem } from '../framework-builder/treeModel'
import {
  nodeStatusLabel,
  nodeStatusVisual,
  nodeTypeLabel
} from '../framework-builder/nodePresentation'
import {
  miniNodeGeometry,
  miniNodeSummary,
  miniStatusPointGeometry
} from './miniMapModel'
import { MiniDisclosureGlyph, MiniDoneGlyph } from './MiniIcons'

interface MiniTreeNodeProps {
  item: TreeItem
  depth: number
  isLastVisibleSibling?: boolean
  expandedIds: ReadonlySet<string>
  currentPathIds: ReadonlySet<string>
  currentNodeId: string | null
  selectedNodeId: string | null
  goals?: ReadonlyMap<string, string>
  onSelect: (nodeId: string) => void
  onToggle: (nodeId: string) => void
  onStatusAction?: (nodeId: string) => void
  pendingNodeId?: string | null
}

function ModuleGlyph(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 2.8 8 4.6v9.2l-8 4.6-8-4.6V7.4l8-4.6Z" />
      <path d="m4.4 7.6 7.6 4.3 7.6-4.3M12 12v8.7" />
    </svg>
  )
}

function DecisionGlyph(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="4" r="2.4" />
      <circle cx="5" cy="19" r="2.4" />
      <circle cx="19" cy="19" r="2.4" />
      <path d="M12 6.5v5M12 11.5 6.5 16.7M12 11.5l5.5 5.2" />
    </svg>
  )
}

export function MiniTreeNode({
  item,
  depth,
  isLastVisibleSibling = true,
  expandedIds,
  currentPathIds,
  currentNodeId,
  selectedNodeId,
  goals,
  onSelect,
  onToggle,
  onStatusAction,
  pendingNodeId = null
}: MiniTreeNodeProps): React.JSX.Element {
  const hasChildren = item.children.length > 0
  const isExpanded = hasChildren && expandedIds.has(item.id)
  const isCurrent = item.id === currentNodeId
  const isSelected = item.id === selectedNodeId
  const isOnCurrentPath = currentPathIds.has(item.id)
  const isExpansionLocked = item.type === 'PROJECT' || (hasChildren && isOnCurrentPath)
  const statusVisual = nodeStatusVisual[item.status]
  const summary = miniNodeSummary(item)
  const geometry = miniNodeGeometry(item, depth, isLastVisibleSibling)
  const statusGeometry = miniStatusPointGeometry(item)
  const hasCurrentPathChild = isExpanded && item.children.some((child) => currentPathIds.has(child.id))
  const glyph = isCurrent ? ''
    : item.status === 'COMPLETED' ? <MiniDoneGlyph />
    : item.status === 'BLOCKED' ? '!'
    : statusVisual.tone === 'paused' ? '—'
    : item.type === 'DECISION' ? <DecisionGlyph />
    : item.type === 'MODULE' ? <ModuleGlyph />
    : ''

  return (
    <li
      className={`mini-tree-node ${item.type === 'PROJECT' ? 'is-root' : ''} ${isOnCurrentPath ? 'is-current-path' : ''}`}
      role="treeitem"
      aria-level={depth - 1 || 1}
      aria-expanded={hasChildren ? isExpanded : undefined}
      aria-selected={isSelected}
      data-node-id={item.id}
      data-node-type={item.type}
      data-node-depth={depth}
      data-node-lane={geometry.lane}
      data-continues-after={geometry.continuesAfter ? 'true' : 'false'}
      style={{
        '--node-x': `${geometry.nodeX}px`,
        '--parent-x': `${geometry.parentX}px`,
        '--row-center': `${geometry.rowCenter}px`
      } as React.CSSProperties}
    >
      <span className="mini-tree-branch" aria-hidden="true">
        <span className="mini-tree-branch-before" />
        {geometry.continuesAfter && <span className="mini-tree-branch-after" />}
        <span className="mini-tree-branch-horizontal" />
      </span>
      <div className={`mini-tree-row ${isSelected ? 'is-selected' : ''} ${isCurrent ? 'is-current' : ''}`}>
        <span className="mini-tree-connector-point" aria-hidden="true" />
        {isExpanded && (
          <span className={`mini-tree-child-stem${hasCurrentPathChild ? ' is-current-path' : ''}`} aria-hidden="true" />
        )}
        {(item.type === 'TASK' || item.type === 'DECISION') && (
          <button type="button" className="mini-node-status-action"
            aria-label={`${item.status === 'COMPLETED' ? '重新打开' : '完成'} ${item.title}`}
            title={item.status === 'COMPLETED' ? '重新打开任务' : '标记为已完成'}
            disabled={pendingNodeId === item.id}
            onClick={(event) => {
              event.stopPropagation()
              onStatusAction?.(item.id)
            }}>
            <span className="mini-node-status-slot" aria-hidden="true">
              <span
                className={`mini-node-status is-${statusVisual.tone} is-type-${item.type.toLowerCase()}${isCurrent ? ' is-current-node' : ''}`}
                style={{
                  '--status-size': `${statusGeometry.size}px`,
                  '--status-offset': `${statusGeometry.offsetTop}px`
                } as React.CSSProperties}
              >
                {glyph}
              </span>
            </span>
          </button>
        )}
        <button
          type="button"
          className="mini-tree-select"
          aria-current={isCurrent ? 'step' : undefined}
          title={`${item.title} · ${nodeTypeLabel[item.type]} · ${nodeStatusLabel[item.status]} · 第 ${depth} 层`}
          onClick={() => {
            onSelect(item.id)
            if (hasChildren && !isExpansionLocked) onToggle(item.id)
          }}
        >
          {(item.type === 'MODULE' || item.type === 'PHASE') && <span className="mini-node-status-slot" aria-hidden="true">
            <span
              className={`mini-node-status is-${statusVisual.tone} is-type-${item.type.toLowerCase()}${isCurrent ? ' is-current-node' : ''}`}
              style={{
                '--status-size': `${statusGeometry.size}px`,
                '--status-offset': `${statusGeometry.offsetTop}px`
              } as React.CSSProperties}
            >
              {glyph}
            </span>
          </span>}
          <span className="sr-only">{nodeStatusLabel[item.status]}</span>
          <span className="mini-node-copy">
            <span className="mini-node-title">{item.title}</span>
            {goals?.get(item.id) && <span className="mini-node-goal" title={goals.get(item.id)}>{goals.get(item.id)}</span>}
          </span>
          {isCurrent && <span className="mini-current-badge">当前</span>}
          <span className="mini-node-summary" aria-label={`${summary.completed}/${summary.total} 项已完成`}>
            {summary.total > 0 ? `${summary.completed}/${summary.total}` : '待规划'}
          </span>
        </button>
        {hasChildren ? (
          <button
            type="button"
            className={`mini-tree-toggle ${isExpansionLocked ? 'is-locked' : ''}`}
            aria-label={isExpansionLocked ? `${item.title} 位于固定展开路径` : `${isExpanded ? '折叠' : '展开'} ${item.title}`}
            aria-disabled={isExpansionLocked}
            onClick={() => {
              if (!isExpansionLocked) onToggle(item.id)
            }}
          >
            <MiniDisclosureGlyph expanded={isExpanded} />
          </button>
        ) : (
          <span className="mini-tree-toggle-spacer" aria-hidden="true" />
        )}
      </div>

      {isExpanded && (
        <ul className="mini-tree-children" role="group">
          {item.children.map((child, index) => (
            <MemoizedMiniTreeNode
              key={child.id}
              item={child}
              depth={depth + 1}
              isLastVisibleSibling={index === item.children.length - 1}
              expandedIds={expandedIds}
              currentPathIds={currentPathIds}
              currentNodeId={currentNodeId}
              selectedNodeId={selectedNodeId}
              goals={goals}
              onSelect={onSelect}
              onToggle={onToggle}
              onStatusAction={onStatusAction}
              pendingNodeId={pendingNodeId}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

const EMPTY_GOALS = new Map<string, string>()

function containsNode(item: TreeItem, nodeId: string | null): boolean {
  if (!nodeId) return false
  if (item.id === nodeId) return true
  return item.children.some((child) => containsNode(child, nodeId))
}

function setChangedInSubtree(
  item: TreeItem,
  previous: ReadonlySet<string>,
  next: ReadonlySet<string>
): boolean {
  if (previous.has(item.id) !== next.has(item.id)) return true
  return item.children.some((child) => setChangedInSubtree(child, previous, next))
}

function goalsChangedInSubtree(
  item: TreeItem,
  previous: ReadonlyMap<string, string>,
  next: ReadonlyMap<string, string>
): boolean {
  if (previous.get(item.id) !== next.get(item.id)) return true
  return item.children.some((child) => goalsChangedInSubtree(child, previous, next))
}

function miniTreeNodePropsEqual(previous: MiniTreeNodeProps, next: MiniTreeNodeProps): boolean {
  if (
    previous.item !== next.item ||
    previous.depth !== next.depth ||
    previous.isLastVisibleSibling !== next.isLastVisibleSibling ||
    previous.onSelect !== next.onSelect ||
    previous.onToggle !== next.onToggle ||
    previous.onStatusAction !== next.onStatusAction
  ) {
    return false
  }
  if (
    previous.goals !== next.goals &&
    goalsChangedInSubtree(next.item, previous.goals ?? EMPTY_GOALS, next.goals ?? EMPTY_GOALS)
  ) {
    return false
  }
  if (
    previous.selectedNodeId !== next.selectedNodeId &&
    (containsNode(next.item, previous.selectedNodeId) || containsNode(next.item, next.selectedNodeId))
  ) {
    return false
  }
  if (
    previous.currentNodeId !== next.currentNodeId &&
    (containsNode(next.item, previous.currentNodeId) || containsNode(next.item, next.currentNodeId))
  ) {
    return false
  }
  if (
    previous.pendingNodeId !== next.pendingNodeId &&
    (containsNode(next.item, previous.pendingNodeId ?? null) || containsNode(next.item, next.pendingNodeId ?? null))
  ) {
    return false
  }
  if (previous.expandedIds !== next.expandedIds && setChangedInSubtree(next.item, previous.expandedIds, next.expandedIds)) {
    return false
  }
  if (
    previous.currentPathIds !== next.currentPathIds &&
    setChangedInSubtree(next.item, previous.currentPathIds, next.currentPathIds)
  ) {
    return false
  }
  return true
}

export const MemoizedMiniTreeNode = memo(MiniTreeNode, miniTreeNodePropsEqual)

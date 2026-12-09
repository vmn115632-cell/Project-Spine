import {
  nodeStatusLabel,
  nodeStatusVisual,
  nodeTypeLabel
} from './nodePresentation'
import type { TreeItem } from './treeModel'

interface TreeNodeProps {
  item: TreeItem
  level?: number
  selectedNodeId: string
  currentNodeId: string | null
  expandedNodeIds: readonly string[]
  onSelect: (nodeId: string) => void
  onToggle: (nodeId: string) => void
}

export function TreeNode({
  item,
  level = 1,
  selectedNodeId,
  currentNodeId,
  expandedNodeIds,
  onSelect,
  onToggle
}: TreeNodeProps): React.JSX.Element {
  const hasChildren = item.children.length > 0
  const isExpanded = hasChildren && expandedNodeIds.includes(item.id)
  const isCurrent = item.id === currentNodeId
  const isSelected = item.id === selectedNodeId
  const statusVisual = nodeStatusVisual[item.status]

  return (
    <li
      className={`tree-node tree-node--${item.type.toLowerCase()}`}
      role="treeitem"
      aria-level={level}
      aria-expanded={hasChildren ? isExpanded : undefined}
      aria-selected={isSelected}
    >
      <div
        className={`tree-node__row${isSelected ? ' is-selected' : ''}`}
      >
        {hasChildren ? (
          <button type="button" className="tree-node__disclosure" aria-label={`${isExpanded ? '折叠' : '展开'} ${item.title}`} onClick={(event) => {
            event.stopPropagation()
            onToggle(item.id)
          }}>
            <span aria-hidden="true">{isExpanded ? '▾' : '▸'}</span>
          </button>
        ) : <span className="tree-node__disclosure is-leaf" aria-hidden="true">·</span>}
        <button
        type="button"
        className="tree-node__select"
        aria-current={isCurrent ? 'step' : undefined}
        data-node-id={item.id}
        data-current-node={isCurrent ? 'true' : undefined}
        onClick={() => onSelect(item.id)}
      >
        <span
          className={`tree-node__marker tree-node__marker--${statusVisual.tone}`}
          aria-hidden="true"
        >
          {statusVisual.icon}
        </span>
        <span className="tree-node__title">{item.title}</span>
        <span className={`node-type node-type--${item.type.toLowerCase()}`}>
          {nodeTypeLabel[item.type]}
        </span>
        <span className={`node-status node-status--${item.status.toLowerCase()}`}>
          {nodeStatusLabel[item.status]}
        </span>
        {isCurrent && <span className="current-node-label">当前</span>}
      </button>
      </div>

      {isExpanded && (
        <ul className="tree-node__children" role="group">
          {item.children.map((child) => (
            <TreeNode
              key={child.id}
              item={child}
              level={level + 1}
              selectedNodeId={selectedNodeId}
              currentNodeId={currentNodeId}
              expandedNodeIds={expandedNodeIds}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

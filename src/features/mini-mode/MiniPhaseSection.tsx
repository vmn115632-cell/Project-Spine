import type { TreeItem } from '../framework-builder/treeModel'
import { MemoizedMiniTreeNode } from './MiniTreeNode'

interface MiniPhaseSectionProps {
  phase: TreeItem
  isCurrentPhase: boolean
  importantMatter: string | null
  expandedIds: ReadonlySet<string>
  currentPathIds: ReadonlySet<string>
  currentNodeId: string | null
  selectedNodeId: string | null
  goals: ReadonlyMap<string, string>
  onSelect: (nodeId: string) => void
  onToggle: (nodeId: string) => void
  onStatusAction?: (nodeId: string) => void
  pendingNodeId?: string | null
}

export function MiniPhaseSection({
  phase, isCurrentPhase, importantMatter, expandedIds, currentPathIds,
  currentNodeId, selectedNodeId, goals, onSelect, onToggle, onStatusAction, pendingNodeId
}: MiniPhaseSectionProps): React.JSX.Element {
  return (
    <section className={`mini-phase-section${isCurrentPhase ? ' is-current-phase' : ''}`}
      aria-label={`${phase.title} 展开区`} data-phase-id={phase.id}>
      <div className="mini-phase-context">
        {isCurrentPhase && goals.get(phase.id) && (
          <div className="mini-phase-goal" title={goals.get(phase.id)}>
            <span className="mini-context-icon" aria-hidden="true">⚑</span>
            <p><strong>阶段目标</strong><span>{goals.get(phase.id)}</span></p>
          </div>
        )}
        {isCurrentPhase && importantMatter && (
          <aside className="mini-important-matter" aria-label="重要事项">
            <span className="mini-context-icon" aria-hidden="true">!</span>
            <p><strong>重要事项</strong><span title={importantMatter}>{importantMatter}</span></p>
          </aside>
        )}
      </div>
      <div className="mini-stage-map">
        <ul className="mini-tree" role="tree" aria-label={`${phase.title} 内部节点`}>
          {phase.children.map((child, index) => (
            <MemoizedMiniTreeNode key={child.id} item={child} depth={2}
              isLastVisibleSibling={index === phase.children.length - 1}
              expandedIds={expandedIds} currentPathIds={currentPathIds}
              currentNodeId={currentNodeId} selectedNodeId={selectedNodeId}
              goals={goals} onSelect={onSelect} onToggle={onToggle}
              onStatusAction={onStatusAction} pendingNodeId={pendingNodeId} />
          ))}
        </ul>
      </div>
    </section>
  )
}

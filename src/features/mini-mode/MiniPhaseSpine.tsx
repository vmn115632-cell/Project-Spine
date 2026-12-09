import type { TreeItem } from '../framework-builder/treeModel'
import { nodeStatusLabel, nodeStatusVisual } from '../framework-builder/nodePresentation'
import { miniPhaseSummary } from './miniMapModel'
import { MiniDisclosureGlyph, MiniDoneGlyph } from './MiniIcons'
import { MiniPhaseSection } from './MiniPhaseSection'

interface MiniPhaseSpineProps {
  phases: TreeItem[]
  currentPhaseId: string | null
  selectedNodeId: string | null
  expandedIds: ReadonlySet<string>
  onSelect: (nodeId: string) => void
  onToggle: (nodeId: string) => void
  currentPathIds: ReadonlySet<string>
  currentNodeId: string | null
  goals: ReadonlyMap<string, string>
  importantMatter: string | null
  onStatusAction?: (nodeId: string) => void
  pendingNodeId?: string | null
}

export function MiniPhaseSpine({
  phases, currentPhaseId, selectedNodeId, expandedIds, onSelect, onToggle,
  currentPathIds, currentNodeId, goals, importantMatter, onStatusAction, pendingNodeId
}: MiniPhaseSpineProps): React.JSX.Element {
  return (
    <nav className="mini-phase-overview" aria-label="项目阶段主脊柱">
      <ol className="mini-phase-spine" role="tree" aria-label="项目阶段">
        {phases.map((phase) => {
          const isCurrent = phase.id === currentPhaseId
          const isExpanded = expandedIds.has(phase.id)
          const status = nodeStatusVisual[phase.status]
          const summary = miniPhaseSummary(phase)
          return (
            <li key={phase.id}
              className={`mini-spine-node is-${status.tone}${isCurrent ? ' is-current-phase' : ''}${selectedNodeId === phase.id ? ' is-selected' : ''}`}
              role="treeitem" aria-level={1} aria-selected={selectedNodeId === phase.id}
              aria-expanded={phase.children.length > 0 ? isExpanded : undefined}
              data-node-id={phase.id} data-node-type="PHASE">
              <div className="mini-phase-row">
                <button type="button" className="mini-phase-select" onClick={() => {
                  onSelect(phase.id)
                  if (phase.children.length > 0) onToggle(phase.id)
                }}
                  aria-current={isCurrent ? 'step' : undefined}
                  title={`${phase.title} · 阶段 · ${nodeStatusLabel[phase.status]} · ${summary.completed}/${summary.total} 项已完成`}>
                  <span className="mini-phase-point-slot" aria-hidden="true">
                    <span className={`mini-phase-point is-${status.tone}`}>
                      {phase.status === 'COMPLETED' ? <MiniDoneGlyph /> : phase.status === 'BLOCKED' ? '!' : status.tone === 'paused' ? '—' : ''}
                    </span>
                  </span>
                  <span className="mini-phase-name">{phase.title}</span>
                  <span className="sr-only">{nodeStatusLabel[phase.status]}</span>
                  <span className="mini-phase-summary" aria-label={`${summary.completed}/${summary.total} 项已完成`}>
                    {summary.total > 0 ? `${summary.completed}/${summary.total}` : '待规划'}
                  </span>
                </button>
                {phase.children.length > 0 && (
                  <button type="button" className="mini-phase-toggle"
                    aria-label={`${isExpanded ? '折叠' : '展开'} ${phase.title}`}
                    onClick={() => onToggle(phase.id)}>
                    <MiniDisclosureGlyph expanded={isExpanded} />
                  </button>
                )}
              </div>
              {isExpanded && (
                <MiniPhaseSection phase={phase} isCurrentPhase={isCurrent}
                  importantMatter={isCurrent ? importantMatter : null}
                  expandedIds={expandedIds} currentPathIds={currentPathIds}
                  currentNodeId={currentNodeId} selectedNodeId={selectedNodeId}
                  goals={goals} onSelect={onSelect} onToggle={onToggle}
                  onStatusAction={onStatusAction} pendingNodeId={pendingNodeId} />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

import { useEffect, useRef } from 'react'

import type { ProjectAggregateDTO } from '../../models/node'
import { TreeNode } from './TreeNode'
import { buildProjectTree } from './treeModel'

interface NodeTreeProps {
  aggregate: ProjectAggregateDTO
  selectedNodeId: string
  expandedNodeIds: readonly string[]
  onSelect: (nodeId: string) => void
  onToggle: (nodeId: string) => void
}

export function NodeTree({
  aggregate,
  selectedNodeId,
  expandedNodeIds,
  onSelect,
  onToggle
}: NodeTreeProps): React.JSX.Element {
  const treeRef = useRef<HTMLUListElement>(null)
  let root

  useEffect(() => {
    if (!aggregate.currentNode) return
    const currentRow = treeRef.current?.querySelector<HTMLElement>('[data-current-node="true"]')
    currentRow?.scrollIntoView({ block: 'nearest' })
  }, [aggregate.currentNode?.id])

  useEffect(() => {
    const rows = treeRef.current?.querySelectorAll<HTMLElement>('[data-node-id]')
    const selectedRow = rows
      ? Array.from(rows).find((row) => row.dataset.nodeId === selectedNodeId)
      : undefined
    selectedRow?.scrollIntoView({ block: 'nearest' })
  }, [selectedNodeId])

  try {
    root = buildProjectTree(aggregate)
  } catch (error: unknown) {
    return (
      <div className="tree-viewer-error" role="alert">
        {error instanceof Error ? error.message : '项目脉络无法显示。'}
      </div>
    )
  }

  return (
    <section className="tree-viewer" aria-labelledby="tree-viewer-heading">
      <div className="tree-viewer__heading">
        <div>
          <p className="eyebrow">树形视图</p>
          <h2 id="tree-viewer-heading">项目脉络</h2>
        </div>
        <span>{aggregate.nodes.length} 个节点</span>
      </div>

      <ul
        ref={treeRef}
        className="node-tree"
        role="tree"
        aria-label={`${aggregate.project.name} 项目脉络`}
      >
        <TreeNode
          item={root}
          selectedNodeId={selectedNodeId}
          currentNodeId={aggregate.currentNode?.id ?? null}
          expandedNodeIds={expandedNodeIds}
          onSelect={onSelect}
          onToggle={onToggle}
        />
      </ul>

      {aggregate.nodes.length === 0 && (
        <p className="tree-empty-message">暂无节点。从新增第一个阶段开始建立项目脉络。</p>
      )}
    </section>
  )
}

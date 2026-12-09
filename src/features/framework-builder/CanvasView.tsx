import { useMemo } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  type NodeMouseHandler,
  type NodeTypes
} from '@xyflow/react'

import type { ProjectAggregateDTO } from '../../models/node'
import { CanvasNode } from './CanvasNode'
import { buildCanvasGraph, type CanvasFlowNode } from './canvasModel'

const canvasNodeTypes = {
  spineNode: CanvasNode
} satisfies NodeTypes

interface CanvasViewProps {
  aggregate: ProjectAggregateDTO
  selectedNodeId: string
  onSelect: (nodeId: string) => void
}

export function CanvasView({
  aggregate,
  selectedNodeId,
  onSelect
}: CanvasViewProps): React.JSX.Element {
  const graph = useMemo(
    () => buildCanvasGraph(aggregate, selectedNodeId),
    [aggregate, selectedNodeId]
  )
  const handleNodeClick: NodeMouseHandler<CanvasFlowNode> = (_event, node) => {
    onSelect(node.id)
  }

  return (
    <section className="canvas-view" aria-labelledby="canvas-view-heading">
      <div className="canvas-view__heading">
        <div>
          <p className="eyebrow">画布视图</p>
          <h2 id="canvas-view-heading">项目结构图</h2>
        </div>
        <span>{aggregate.nodes.length + 1} 个图形节点</span>
      </div>

      <div className="canvas-view__surface">
        <ReactFlow<CanvasFlowNode>
          nodes={graph.nodes}
          edges={graph.edges}
          nodeTypes={canvasNodeTypes}
          onNodeClick={handleNodeClick}
          nodesDraggable={false}
          nodesConnectable={false}
          edgesReconnectable={false}
          edgesFocusable={false}
          deleteKeyCode={null}
          zoomOnDoubleClick={false}
          minZoom={0.3}
          maxZoom={1.5}
          ariaLabelConfig={{
            'controls.ariaLabel': '画布控制',
            'controls.zoomIn.ariaLabel': '放大',
            'controls.zoomOut.ariaLabel': '缩小',
            'controls.fitView.ariaLabel': '适应画布',
            'node.a11yDescription.default': '按回车或空格选择节点。',
            'node.a11yDescription.keyboardDisabled': '按回车或空格选择节点。'
          }}
          fitView
          fitViewOptions={{ padding: 0.18, maxZoom: 1 }}
          aria-label={`${aggregate.project.name} 画布视图`}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#d6deeb" />
          <Controls showInteractive={false} position="bottom-left" />
        </ReactFlow>
      </div>
    </section>
  )
}

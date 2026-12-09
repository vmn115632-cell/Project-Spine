import { Handle, Position, type NodeProps } from '@xyflow/react'

import type { CanvasFlowNode } from './canvasModel'

export function CanvasNode({ data, selected }: NodeProps<CanvasFlowNode>): React.JSX.Element {
  return (
    <article
      className={`canvas-node canvas-node--${data.type.toLowerCase()} canvas-node--${data.statusTone}${selected ? ' is-selected' : ''}${data.isCurrent ? ' is-current' : ''}`}
      data-canvas-node-title={data.title}
    >
      {data.hasParent && (
        <Handle
          className="canvas-node__handle"
          type="target"
          position={Position.Top}
          isConnectable={false}
        />
      )}
      <div className="canvas-node__topline">
        <span className={`canvas-node__status-icon canvas-node__status-icon--${data.statusTone}`} aria-hidden="true">
          {data.statusIcon}
        </span>
        <span className={`node-type node-type--${data.type.toLowerCase()}`}>
          {data.typeLabel}
        </span>
        {data.isCurrent && <span className="canvas-node__current">当前</span>}
      </div>
      <h3>{data.title}</h3>
      <span className="canvas-node__status-text">{data.statusLabel}</span>
      {data.hasChildren && (
        <Handle
          className="canvas-node__handle"
          type="source"
          position={Position.Bottom}
          isConnectable={false}
        />
      )}
    </article>
  )
}

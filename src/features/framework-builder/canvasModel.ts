import type { Edge, Node } from '@xyflow/react'

import type { ProjectAggregateDTO } from '../../models/node'
import {
  nodeStatusLabel,
  nodeStatusVisual,
  nodeTypeLabel,
  type NodeStatusVisual
} from './nodePresentation'
import { buildProjectTree, type TreeItem, type TreeItemType } from './treeModel'

export const CANVAS_NODE_WIDTH = 220
export const CANVAS_NODE_HEIGHT = 104
const HORIZONTAL_GAP = 42
const VERTICAL_GAP = 76

export interface CanvasNodeData extends Record<string, unknown> {
  title: string
  type: TreeItemType
  typeLabel: string
  statusLabel: string
  statusIcon: string
  statusTone: NodeStatusVisual
  isCurrent: boolean
  hasParent: boolean
  hasChildren: boolean
}

export type CanvasFlowNode = Node<CanvasNodeData, 'spineNode'>

export interface CanvasGraph {
  nodes: CanvasFlowNode[]
  edges: Edge[]
}

interface LayoutBranch {
  item: TreeItem
  width: number
  children: LayoutBranch[]
}

function measureBranch(item: TreeItem): LayoutBranch {
  const children = item.children.map(measureBranch)
  const childrenWidth = children.reduce((total, child) => total + child.width, 0)
  const gapsWidth = Math.max(0, children.length - 1) * HORIZONTAL_GAP

  return {
    item,
    children,
    width: Math.max(CANVAS_NODE_WIDTH, childrenWidth + gapsWidth)
  }
}

export function buildCanvasGraph(
  aggregate: ProjectAggregateDTO,
  selectedNodeId: string
): CanvasGraph {
  const root = measureBranch(buildProjectTree(aggregate))
  const currentNodeId = aggregate.currentNode?.id ?? null
  const nodes: CanvasFlowNode[] = []
  const edges: Edge[] = []

  const placeBranch = (
    branch: LayoutBranch,
    left: number,
    depth: number,
    parentId: string | null
  ): void => {
    const visual = nodeStatusVisual[branch.item.status]
    nodes.push({
      id: branch.item.id,
      type: 'spineNode',
      position: {
        x: left + branch.width / 2 - CANVAS_NODE_WIDTH / 2,
        y: depth * (CANVAS_NODE_HEIGHT + VERTICAL_GAP)
      },
      width: CANVAS_NODE_WIDTH,
      height: CANVAS_NODE_HEIGHT,
      draggable: false,
      connectable: false,
      deletable: false,
      selectable: true,
      selected: branch.item.id === selectedNodeId,
      ariaLabel: `${nodeTypeLabel[branch.item.type]} ${branch.item.title}，${nodeStatusLabel[branch.item.status]}`,
      data: {
        title: branch.item.title,
        type: branch.item.type,
        typeLabel: nodeTypeLabel[branch.item.type],
        statusLabel: nodeStatusLabel[branch.item.status],
        statusIcon: visual.icon,
        statusTone: visual.tone,
        isCurrent: branch.item.id === currentNodeId,
        hasParent: parentId !== null,
        hasChildren: branch.children.length > 0
      }
    })

    if (parentId) {
      edges.push({
        id: `edge:${parentId}:${branch.item.id}`,
        source: parentId,
        target: branch.item.id,
        type: 'smoothstep',
        selectable: false,
        deletable: false,
        focusable: false,
        style: { stroke: '#b9c5d8', strokeWidth: 1.5 }
      })
    }

    let childLeft = left
    for (const child of branch.children) {
      placeBranch(child, childLeft, depth + 1, branch.item.id)
      childLeft += child.width + HORIZONTAL_GAP
    }
  }

  placeBranch(root, 0, 0, null)
  return { nodes, edges }
}

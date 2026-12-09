import type { ProjectAggregateDTO } from '../../models/node'
import type { MiniWindowSizePreset } from '../../models/miniWindow'
import type { MiniProjectUiState } from '../../models/uiState'
import {
  buildProjectTree,
  countTreeDescendants,
  getTreePath,
  type TreeItem
} from '../framework-builder/treeModel'

export function miniProjectTree(aggregate: ProjectAggregateDTO): TreeItem {
  return buildProjectTree(aggregate)
}

export function reconcileMiniProjectTree(
  previous: TreeItem | null,
  next: TreeItem
): TreeItem {
  if (!previous || previous.id !== next.id || previous.children.length !== next.children.length) {
    return next
  }

  const children = next.children.map((child, index) =>
    reconcileMiniProjectTree(previous.children[index] ?? null, child)
  )
  const childrenUnchanged = children.every((child, index) => child === previous.children[index])
  const nodeUnchanged = previous.title === next.title &&
    previous.type === next.type &&
    previous.status === next.status

  if (nodeUnchanged && childrenUnchanged) return previous
  return { ...next, children }
}

export function miniCurrentPathIds(
  aggregate: ProjectAggregateDTO,
  root: TreeItem = miniProjectTree(aggregate)
): string[] {
  if (!aggregate.currentNode) return [root.id]
  const path = getTreePath(root, aggregate.currentNode.id)
  return path.length > 0 ? path.map((item) => item.id) : [root.id]
}

export function miniCurrentPathLabel(
  aggregate: ProjectAggregateDTO,
  root: TreeItem = miniProjectTree(aggregate)
): string | null {
  if (!aggregate.currentNode) return null
  const path = getTreePath(root, aggregate.currentNode.id)
  const nodePath = path.filter((item) => item.type !== 'PROJECT')
  if (nodePath.length === 0) return aggregate.currentNode.name
  return nodePath.map((item) => item.title).join(' / ')
}

export function miniDefaultExpandedIds(
  aggregate: ProjectAggregateDTO,
  _sizePreset: MiniWindowSizePreset,
  root: TreeItem = miniProjectTree(aggregate)
): string[] {
  const expanded = new Set<string>(miniCurrentPathIds(aggregate, root))
  expanded.add(root.id)

  return [...expanded]
}

export function toggleMiniExpandedNode(
  expandedIds: readonly string[],
  nodeId: string,
  currentPathIds: readonly string[]
): string[] {
  if (currentPathIds.includes(nodeId)) return [...expandedIds]
  const next = new Set(expandedIds)
  if (next.has(nodeId)) next.delete(nodeId)
  else next.add(nodeId)
  return [...next]
}

export function visibleMiniNodeIds(root: TreeItem, expandedIds: readonly string[]): string[] {
  const expanded = new Set(expandedIds)
  const visible: string[] = []
  const visit = (item: TreeItem): void => {
    visible.push(item.id)
    if (expanded.has(item.id)) item.children.forEach(visit)
  }
  visit(root)
  return visible
}

export function hiddenMiniDescendantCount(item: TreeItem): number {
  return countTreeDescendants(item)
}

// Read-only context from the shared aggregate, never a second Node model.
export function miniPathGoals(aggregate: ProjectAggregateDTO): ReadonlyMap<string, string> {
  const path = miniCurrentPathIds(aggregate)
  const pathNodes = path.flatMap((id) => aggregate.nodes.filter((node) => node.id === id))
  const phase = pathNodes.find((node) => node.type === 'PHASE')
  const nearestModule = [...pathNodes].reverse().find((node) => node.type === 'MODULE')
  const currentPath = new Set([aggregate.currentNode?.id, phase?.id, nearestModule?.id])
  return new Map(aggregate.nodes.flatMap((node) => {
    const goal = node.description?.replace(/\s+/g, ' ').trim()
    return currentPath.has(node.id) && goal ? [[node.id, goal] as const] : []
  }))
}

export function resolveMiniExpansion(
  aggregate: ProjectAggregateDTO,
  sizePreset: MiniWindowSizePreset,
  preferences: Readonly<Record<string, boolean>>
): string[] {
  const expanded = new Set(miniDefaultExpandedIds(aggregate, sizePreset))
  const valid = new Set(aggregate.nodes.filter((node) => node.type === 'PHASE' || node.type === 'MODULE').map((node) => node.id))
  for (const [id, isOpen] of Object.entries(preferences)) {
    if (!valid.has(id)) continue
    if (isOpen) expanded.add(id)
    else expanded.delete(id)
  }
  for (const id of miniCurrentPathIds(aggregate)) {
    expanded.add(id)
  }
  return [...expanded]
}

export function miniStructureKey(aggregate: ProjectAggregateDTO): string {
  return aggregate.nodes
    .map((node) => `${node.id}:${node.parentId ?? ''}:${node.sortOrder}`)
    .join('|')
}

export function canRestoreMiniScroll(
  saved: MiniProjectUiState | undefined,
  aggregate: ProjectAggregateDTO
): boolean {
  return saved !== undefined &&
    saved.currentNodeId === (aggregate.currentNode?.id ?? null) &&
    saved.structureKey === miniStructureKey(aggregate)
}

export function miniCurrentPhase(
  aggregate: ProjectAggregateDTO,
  root: TreeItem = miniProjectTree(aggregate)
): TreeItem | null {
  if (!aggregate.currentNode) return null
  return getTreePath(root, aggregate.currentNode.id).find((item) => item.type === 'PHASE') ?? null
}

export function miniPhaseSummary(phase: TreeItem): { completed: number; total: number } {
  let completed = 0
  let total = 0
  const visit = (item: TreeItem): void => {
    if (item.type === 'TASK' || item.type === 'DECISION') {
      total += 1
      if (item.status === 'COMPLETED') completed += 1
    }
    item.children.forEach(visit)
  }
  visit(phase)
  return { completed, total }
}

export function miniNodeSummary(item: TreeItem): { completed: number; total: number } {
  if (item.type === 'TASK' || item.type === 'DECISION') {
    return { completed: item.status === 'COMPLETED' ? 1 : 0, total: 1 }
  }
  return miniPhaseSummary(item)
}

export function miniImportantMatter(aggregate: ProjectAggregateDTO): string | null {
  const phase = miniCurrentPhase(aggregate)
  const notes = aggregate.nodes.find((node) => node.id === phase?.id)?.notes
  return notes?.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? null
}

export const MINI_LANE_STEP = 17
export const MINI_ROW_CENTER = 14
export const MINI_ROW_HEIGHT = 28
export const MINI_SELECT_PADDING_TOP = 6
export const MINI_STATUS_COLUMN_WIDTH = 10

export interface MiniNodeGeometry {
  lane: number
  nodeX: number
  parentX: number
  rowCenter: number
  continuesAfter: boolean
}

// Phase owns level 0. Visible descendants use the real hierarchy at levels 1–4.
export function miniNodeLane(item: TreeItem, depth: number): number {
  if (item.type === 'PROJECT' || item.type === 'PHASE') return 0
  return Math.min(4, Math.max(1, depth - 1))
}

export function miniNodeGeometry(
  item: TreeItem,
  depth: number,
  isLastVisibleSibling: boolean
): MiniNodeGeometry {
  const lane = miniNodeLane(item, depth)
  return {
    lane,
    nodeX: lane * MINI_LANE_STEP,
    parentX: (lane - 1) * MINI_LANE_STEP,
    rowCenter: MINI_ROW_CENTER,
    continuesAfter: !isLastVisibleSibling
  }
}

export function miniStatusPointGeometry(item: TreeItem): {
  size: number
  offsetTop: number
  centerX: number
  centerY: number
} {
  const size = item.type === 'MODULE' ? 10 : 8
  return {
    size,
    offsetTop: MINI_ROW_CENTER - MINI_SELECT_PADDING_TOP - size / 2,
    centerX: MINI_STATUS_COLUMN_WIDTH / 2,
    centerY: MINI_ROW_CENTER
  }
}

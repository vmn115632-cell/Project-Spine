import type {
  ActionStatus,
  ContainerStatus,
  Node,
  NodeDTO,
  ProjectAggregateDTO
} from '../../src/models/node'
import type { Project, ProjectNodeSummary } from '../../src/models/project'

function isActionNode(node: Node): node is Extract<Node, { type: 'TASK' | 'DECISION' }> {
  return node.type === 'TASK' || node.type === 'DECISION'
}

function deriveContainerStatus(actionStatuses: ActionStatus[]): ContainerStatus {
  if (actionStatuses.length === 0) {
    return 'EMPTY'
  }

  if (actionStatuses.every((status) => status === 'COMPLETED')) {
    return 'COMPLETED'
  }

  if (actionStatuses.every((status) => status === 'NOT_STARTED')) {
    return 'NOT_STARTED'
  }

  const incompleteStatuses = actionStatuses.filter((status) => status !== 'COMPLETED')
  if (incompleteStatuses.every((status) => status === 'BLOCKED')) {
    return 'BLOCKED'
  }

  return 'IN_PROGRESS'
}

function orderedChildren(nodes: Node[]): Map<string | null, Node[]> {
  const children = new Map<string | null, Node[]>()

  for (const node of nodes) {
    const siblings = children.get(node.parentId) ?? []
    siblings.push(node)
    children.set(node.parentId, siblings)
  }

  for (const siblings of children.values()) {
    siblings.sort((left, right) => left.sortOrder - right.sortOrder)
  }

  return children
}

export function toProjectAggregate(project: Project, nodes: Node[]): ProjectAggregateDTO {
  const children = orderedChildren(nodes)
  const statusCache = new Map<string, ActionStatus[]>()

  const descendantActionStatuses = (nodeId: string, path = new Set<string>()): ActionStatus[] => {
    const cached = statusCache.get(nodeId)
    if (cached) {
      return cached
    }

    if (path.has(nodeId)) {
      throw new Error('项目节点结构存在循环。')
    }

    const nextPath = new Set(path)
    nextPath.add(nodeId)
    const statuses = (children.get(nodeId) ?? []).flatMap((child) =>
      isActionNode(child)
        ? [child.actionStatus]
        : descendantActionStatuses(child.id, nextPath)
    )
    statusCache.set(nodeId, statuses)
    return statuses
  }

  const nodeDtos: NodeDTO[] = nodes.map((node) => {
    if (isActionNode(node)) {
      return { ...node, containerStatus: null }
    }

    return {
      ...node,
      containerStatus: deriveContainerStatus(descendantActionStatuses(node.id))
    }
  })

  const orderedActions: Array<Extract<Node, { type: 'TASK' | 'DECISION' }>> = []
  const visit = (parentId: string | null): void => {
    for (const child of children.get(parentId) ?? []) {
      if (isActionNode(child)) {
        orderedActions.push(child)
      } else {
        visit(child.id)
      }
    }
  }
  visit(null)

  const current = orderedActions.find((node) => node.actionStatus === 'IN_PROGRESS') ?? null
  const currentIndex = current ? orderedActions.findIndex((node) => node.id === current.id) : -1
  const nextCandidates = currentIndex >= 0 ? orderedActions.slice(currentIndex + 1) : orderedActions
  const next = nextCandidates.find((node) => node.actionStatus === 'NOT_STARTED') ?? null
  const completedCount = orderedActions.filter((node) => node.actionStatus === 'COMPLETED').length

  const summarize = (node: Node | null): ProjectNodeSummary | null =>
    node ? { id: node.id, name: node.title } : null

  return {
    project: { ...project },
    nodes: nodeDtos,
    progressPercent:
      orderedActions.length === 0 ? 0 : Math.round((completedCount / orderedActions.length) * 100),
    currentNode: summarize(current),
    nextNode: summarize(next),
    blockedCount: orderedActions.filter((node) => node.actionStatus === 'BLOCKED').length
  }
}

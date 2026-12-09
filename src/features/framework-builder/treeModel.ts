import type {
  ActionStatus,
  ContainerStatus,
  NodeDTO,
  NodeType,
  ProjectAggregateDTO
} from '../../models/node'
import type { ProjectStatus } from '../../models/project'

export type TreeItemType = 'PROJECT' | NodeType
export type TreeItemStatus = ProjectStatus | ActionStatus | ContainerStatus

export interface TreeItem {
  id: string
  title: string
  type: TreeItemType
  status: TreeItemStatus
  children: TreeItem[]
}

export function findTreeItem(root: TreeItem, nodeId: string): TreeItem | null {
  if (root.id === nodeId) {
    return root
  }

  for (const child of root.children) {
    const match = findTreeItem(child, nodeId)
    if (match) return match
  }

  return null
}

export function getTreePath(root: TreeItem, nodeId: string): TreeItem[] {
  if (root.id === nodeId) {
    return [root]
  }

  for (const child of root.children) {
    const childPath = getTreePath(child, nodeId)
    if (childPath.length > 0) {
      return [root, ...childPath]
    }
  }

  return []
}

export function countTreeDescendants(item: TreeItem): number {
  return item.children.reduce(
    (count, child) => count + 1 + countTreeDescendants(child),
    0
  )
}

function nodeStatus(node: NodeDTO): ActionStatus | ContainerStatus {
  return node.type === 'PHASE' || node.type === 'MODULE'
    ? node.containerStatus
    : node.actionStatus
}

function compareByOrder(left: NodeDTO, right: NodeDTO): number {
  return left.sortOrder - right.sortOrder
}

export function buildProjectTree(aggregate: ProjectAggregateDTO): TreeItem {
  const nodeById = new Map(aggregate.nodes.map((node) => [node.id, node]))
  if (nodeById.size !== aggregate.nodes.length) {
    throw new Error('项目脉络包含重复节点。')
  }

  const childrenByParent = new Map<string | null, NodeDTO[]>()
  for (const node of aggregate.nodes) {
    const siblings = childrenByParent.get(node.parentId) ?? []
    siblings.push(node)
    childrenByParent.set(node.parentId, siblings)
  }

  for (const siblings of childrenByParent.values()) {
    siblings.sort(compareByOrder)
  }

  const visited = new Set<string>()
  const toTreeItem = (node: NodeDTO, path: Set<string>): TreeItem => {
    if (path.has(node.id)) {
      throw new Error('项目脉络包含循环关系。')
    }

    const nextPath = new Set(path)
    nextPath.add(node.id)
    visited.add(node.id)

    return {
      id: node.id,
      title: node.title,
      type: node.type,
      status: nodeStatus(node),
      children: (childrenByParent.get(node.id) ?? []).map((child) =>
        toTreeItem(child, nextPath)
      )
    }
  }

  const rootChildren = (childrenByParent.get(null) ?? []).map((node) =>
    toTreeItem(node, new Set())
  )

  if (visited.size !== aggregate.nodes.length) {
    throw new Error('项目脉络包含无法连接到 Project 的节点。')
  }

  return {
    id: aggregate.project.id,
    title: aggregate.project.name,
    type: 'PROJECT',
    status: aggregate.project.status,
    children: rootChildren
  }
}

import type { ProjectAggregateDTO } from '../models/node'

function existingContainerIds(aggregate: ProjectAggregateDTO): Set<string> {
  return new Set([
    aggregate.project.id,
    ...aggregate.nodes
      .filter((node) => node.type === 'PHASE' || node.type === 'MODULE')
      .map((node) => node.id)
  ])
}

export function currentNodeAncestorIds(aggregate: ProjectAggregateDTO): string[] {
  const currentNodeId = aggregate.currentNode?.id
  if (!currentNodeId) return [aggregate.project.id]

  return nodeAncestorIds(aggregate, currentNodeId)
}

export function nodeAncestorIds(
  aggregate: ProjectAggregateDTO,
  nodeId: string
): string[] {
  if (nodeId === aggregate.project.id) return [aggregate.project.id]

  const nodesById = new Map(aggregate.nodes.map((node) => [node.id, node]))
  if (!nodesById.has(nodeId)) return []
  const ancestors: string[] = []
  const visited = new Set<string>()
  let node = nodesById.get(nodeId)

  while (node?.parentId) {
    if (visited.has(node.parentId)) break
    visited.add(node.parentId)
    ancestors.unshift(node.parentId)
    node = nodesById.get(node.parentId)
  }

  return [aggregate.project.id, ...ancestors]
}

export function normalizeExpandedNodeIds(
  aggregate: ProjectAggregateDTO,
  candidateIds: readonly string[]
): string[] {
  const validIds = existingContainerIds(aggregate)
  return [...new Set(candidateIds)].filter((nodeId) => validIds.has(nodeId))
}

export function expandedNodeIdsOnProjectOpen(
  aggregate: ProjectAggregateDTO,
  savedIds: readonly string[]
): string[] {
  return normalizeExpandedNodeIds(aggregate, [
    aggregate.project.id,
    ...savedIds,
    ...currentNodeAncestorIds(aggregate)
  ])
}

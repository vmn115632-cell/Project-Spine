import type { Project, ProjectSummaryDTO } from '../../src/models/project'
import type { Node } from '../../src/models/node'
import { toProjectAggregate } from './projectAggregate'

export function toProjectSummary(project: Project, nodes: Node[] = []): ProjectSummaryDTO {
  const aggregate = toProjectAggregate(project, nodes)

  return {
    ...project,
    nodeCount: nodes.length,
    progressPercent: aggregate.progressPercent,
    currentNode: aggregate.currentNode,
    nextNode: aggregate.nextNode,
    blockedCount: aggregate.blockedCount
  }
}

import type { Project } from '../../src/models/project'
import type { Node } from '../../src/models/node'

export interface ProjectRepository {
  list(): Promise<Project[]>
  findById(projectId: string): Promise<Project | null>
  listAllNodes(): Promise<Node[]>
  listNodes(projectId: string): Promise<Node[]>
  save(project: Project): Promise<void>
  saveNodeChanges(project: Project, nodes: Node[]): Promise<void>
  saveAggregate(project: Project, nodes: Node[]): Promise<void>
  deleteProject?(projectId: string): Promise<void>
}

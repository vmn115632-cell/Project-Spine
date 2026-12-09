import type { Project } from '../../src/models/project'
import type { Node } from '../../src/models/node'

import type { ProjectRepository } from './projectRepository'

function cloneProject(project: Project): Project {
  return { ...project }
}

function cloneNode(node: Node): Node {
  return {
    ...node,
    checklistItems: node.checklistItems.map((item) => ({ ...item })),
    outputs: node.outputs.map((item) => ({ ...item }))
  }
}

export class InMemoryProjectRepository implements ProjectRepository {
  private readonly projects = new Map<string, Project>()
  private readonly nodesByProject = new Map<string, Node[]>()

  async list(): Promise<Project[]> {
    return Array.from(this.projects.values(), cloneProject)
  }

  async findById(projectId: string): Promise<Project | null> {
    const project = this.projects.get(projectId)
    return project ? cloneProject(project) : null
  }

  async listAllNodes(): Promise<Node[]> {
    return Array.from(this.nodesByProject.values()).flatMap((nodes) => nodes.map(cloneNode))
  }

  async listNodes(projectId: string): Promise<Node[]> {
    return (this.nodesByProject.get(projectId) ?? []).map(cloneNode)
  }

  async save(project: Project): Promise<void> {
    this.projects.set(project.id, cloneProject(project))
  }

  async saveNodeChanges(project: Project, nodes: Node[]): Promise<void> {
    if (nodes.some((node) => node.projectId !== project.id)) {
      throw new Error('不能保存包含其他项目节点的变更。')
    }
    const current = this.nodesByProject.get(project.id) ?? []
    const changes = new Map(nodes.map((node) => [node.id, cloneNode(node)]))
    this.projects.set(project.id, cloneProject(project))
    this.nodesByProject.set(project.id, current.map((node) => changes.get(node.id) ?? node))
  }

  async saveAggregate(project: Project, nodes: Node[]): Promise<void> {
    if (nodes.some((node) => node.projectId !== project.id)) {
      throw new Error('不能保存包含其他项目节点的聚合。')
    }

    const projectSnapshot = cloneProject(project)
    const nodeSnapshot = nodes.map(cloneNode)
    this.projects.set(project.id, projectSnapshot)
    this.nodesByProject.set(project.id, nodeSnapshot)
  }

  async deleteProject(projectId: string): Promise<void> {
    this.projects.delete(projectId)
    this.nodesByProject.delete(projectId)
  }
}

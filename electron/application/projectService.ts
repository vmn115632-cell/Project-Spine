import { randomUUID } from 'node:crypto'

import {
  validateProjectBlueprint,
  type BlueprintActionStatus,
  type ImportProjectBlueprintInput,
  type ProjectBlueprintNodeV01
} from '../../src/models/blueprint'
import type { ActionStatus, Node } from '../../src/models/node'
import type {
  CreateProjectInput,
  DeleteProjectInput,
  DeleteProjectResult,
  Project,
  ProjectSummaryDTO,
  UpdateProjectInput,
  UpdateProjectResult
} from '../../src/models/project'
import { toProjectSummary } from '../domain/project'
import { toProjectAggregate } from '../domain/projectAggregate'
import type { ProjectRepository } from '../storage/projectRepository'

const PROJECT_NAME_LIMIT = 80
const PROJECT_GOAL_LIMIT = 500

const blueprintStatus: Record<BlueprintActionStatus, ActionStatus> = {
  todo: 'NOT_STARTED',
  doing: 'IN_PROGRESS',
  blocked: 'BLOCKED',
  done: 'COMPLETED'
}

export class ProjectService {
  constructor(
    private readonly repository: ProjectRepository,
    private readonly createProtectionBackup: () => Promise<void> = async () => undefined
  ) {}

  async listSummaries(): Promise<ProjectSummaryDTO[]> {
    const [projects, nodes] = await Promise.all([
      this.repository.list(),
      this.repository.listAllNodes()
    ])
    const nodesByProject = new Map<string, typeof nodes>()

    for (const node of nodes) {
      const projectNodes = nodesByProject.get(node.projectId) ?? []
      projectNodes.push(node)
      nodesByProject.set(node.projectId, projectNodes)
    }

    return projects
      .sort((left, right) => {
        if (left.isStarred !== right.isStarred) {
          return left.isStarred ? -1 : 1
        }

        return right.updatedAt - left.updatedAt
      })
      .map((project) => toProjectSummary(project, nodesByProject.get(project.id) ?? []))
  }

  async create(input: CreateProjectInput): Promise<ProjectSummaryDTO> {
    const name = input.name.trim()
    const goal = input.goal.trim()

    if (name.length === 0) {
      throw new Error('项目名称不能为空。')
    }

    if (name.length > PROJECT_NAME_LIMIT) {
      throw new Error(`项目名称不能超过 ${PROJECT_NAME_LIMIT} 个字符。`)
    }

    if (goal.length > PROJECT_GOAL_LIMIT) {
      throw new Error(`项目描述不能超过 ${PROJECT_GOAL_LIMIT} 个字符。`)
    }

    const now = Date.now()
    const project: Project = {
      id: randomUUID(),
      name,
      goal: goal.length > 0 ? goal : null,
      status: 'ACTIVE',
      isStarred: false,
      revision: 0,
      archivedFromStatus: null,
      createdAt: now,
      updatedAt: now,
      lastCompletedAt: null,
      lastArchivedAt: null
    }

    await this.repository.save(project)
    return toProjectSummary(project)
  }

  async update(input: UpdateProjectInput): Promise<UpdateProjectResult> {
    if (!input || typeof input.projectId !== 'string' || input.projectId.trim().length === 0) {
      throw new Error('项目标识无效。')
    }
    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 0) {
      throw new Error('项目版本无效。')
    }
    if (typeof input.name !== 'string' || typeof input.goal !== 'string') {
      throw new Error('项目基础信息格式无效。')
    }

    const name = input.name.trim()
    const goal = input.goal.trim()
    if (name.length === 0) throw new Error('项目名称不能为空。')
    if (name.length > PROJECT_NAME_LIMIT) {
      throw new Error(`项目名称不能超过 ${PROJECT_NAME_LIMIT} 个字符。`)
    }
    if (goal.length > PROJECT_GOAL_LIMIT) {
      throw new Error(`项目描述不能超过 ${PROJECT_GOAL_LIMIT} 个字符。`)
    }

    const project = await this.repository.findById(input.projectId)
    if (!project) throw new Error('项目不存在或已被删除。')
    if (project.revision !== input.expectedRevision) {
      throw new Error('项目已在其他操作中更新，请刷新后重试。')
    }

    const nodes = await this.repository.listNodes(project.id)
    const updated: Project = {
      ...project,
      name,
      goal: goal.length > 0 ? goal : null,
      revision: project.revision + 1,
      updatedAt: Date.now()
    }
    await this.repository.save(updated)
    return {
      summary: toProjectSummary(updated, nodes),
      aggregate: toProjectAggregate(updated, nodes)
    }
  }

  async importBlueprint(input: ImportProjectBlueprintInput): Promise<ProjectSummaryDTO> {
    const validation = validateProjectBlueprint(input?.blueprint)
    if (!validation.blueprint || validation.errors.length > 0) {
      const first = validation.errors[0]
      throw new Error(first ? `Blueprint 无效：${first.path} ${first.message}` : 'Blueprint 无效。')
    }

    const blueprint = validation.blueprint
    const now = Date.now()
    const project: Project = {
      id: randomUUID(),
      name: blueprint.project.name,
      goal: blueprint.project.description ?? null,
      status: 'ACTIVE',
      isStarred: false,
      revision: 0,
      archivedFromStatus: null,
      createdAt: now,
      updatedAt: now,
      lastCompletedAt: null,
      lastArchivedAt: null
    }
    const nodes: Node[] = []

    const appendNodes = (
      blueprintNodes: ProjectBlueprintNodeV01[],
      parentId: string | null
    ): void => {
      blueprintNodes.forEach((source, sortOrder) => {
        const id = randomUUID()
        const checklistItems = (source.tasks ?? []).map((item) => ({
          id: randomUUID(),
          title: item.title,
          isCompleted: item.isCompleted ?? false,
          createdAt: now,
          updatedAt: now
        }))
        const outputs = (source.outputs ?? []).map((title) => ({
          id: randomUUID(), title, createdAt: now, updatedAt: now
        }))
        const common = {
          id,
          projectId: project.id,
          title: source.title,
          description: source.goal ?? null,
          checklistItems,
          outputs,
          definitionOfDone: source.definitionOfDone ?? null,
          notes: source.notes ?? null,
          sortOrder,
          createdAt: now,
          updatedAt: now
        }

        if (source.type === 'phase') {
          nodes.push({ ...common, type: 'PHASE', parentId: null, actionStatus: null })
        } else if (source.type === 'module') {
          if (!parentId) throw new Error('Blueprint Module 缺少合法父节点。')
          nodes.push({ ...common, type: 'MODULE', parentId, actionStatus: null })
        } else {
          if (!parentId) throw new Error('Blueprint 行动节点缺少合法父节点。')
          const actionStatus = blueprintStatus[source.status ?? 'todo']
          const actionCommon = {
            ...common,
            parentId,
            actionStatus,
            blockedReason: actionStatus === 'BLOCKED' ? source.blockedReason ?? null : null,
            startedAt: actionStatus === 'IN_PROGRESS' || actionStatus === 'COMPLETED' ? now : null,
            completedAt: actionStatus === 'COMPLETED' ? now : null
          }
          if (source.type === 'task') {
            nodes.push({ ...actionCommon, type: 'TASK', decisionResult: null, decisionResultUpdatedAt: null })
          } else {
            nodes.push({
              ...actionCommon,
              type: 'DECISION',
              decisionResult: source.decisionResult ?? null,
              decisionResultUpdatedAt: source.decisionResult ? now : null
            })
          }
        }
        appendNodes(source.children, id)
      })
    }

    appendNodes(blueprint.nodes, null)
    await this.repository.saveAggregate(project, nodes)
    return toProjectSummary(project, nodes)
  }

  async delete(input: DeleteProjectInput): Promise<DeleteProjectResult> {
    if (!input?.confirmed) throw new Error('删除项目需要明确确认。')
    if (typeof input.projectId !== 'string' || input.projectId.length === 0) throw new Error('项目标识无效。')
    const project = await this.repository.findById(input.projectId)
    if (!project) throw new Error('项目不存在或已被删除。')
    if (input.expectedName !== project.name) throw new Error('项目名称已变化，请重新确认删除。')
    const deletedNodeCount = (await this.repository.listNodes(project.id)).length
    await this.createProtectionBackup()
    if (!this.repository.deleteProject) throw new Error('当前存储不支持删除项目。')
    await this.repository.deleteProject(project.id)
    return {
      deletedProjectId: project.id,
      deletedNodeCount,
      projects: await this.listSummaries()
    }
  }
}

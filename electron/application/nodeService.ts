import { randomUUID } from 'node:crypto'

import type {
  ActionStatus,
  CreateNodeInput,
  DeleteNodeInput,
  MoveNodeInput,
  Node,
  NodeDTO,
  NodeChecklistItem,
  NodeChecklistItemInput,
  NodeCommandResult,
  NodeOutputItem,
  NodeOutputItemInput,
  NodeType,
  SetCurrentNodeInput,
  UpdateNodeInput
} from '../../src/models/node'
import type { Project } from '../../src/models/project'
import { toProjectAggregate } from '../domain/projectAggregate'
import type { ProjectRepository } from '../storage/projectRepository'

const NODE_TITLE_LIMIT = 120
const BLOCKED_REASON_LIMIT = 500
const DECISION_RESULT_LIMIT = 1000
const NODE_GOAL_LIMIT = 1000
const CHECKLIST_ITEM_LIMIT = 100
const CHECKLIST_TITLE_LIMIT = 200
const OUTPUT_ITEM_LIMIT = 50
const OUTPUT_TITLE_LIMIT = 500
const DEFINITION_OF_DONE_LIMIT = 2000
const NOTES_LIMIT = 5000
const MAX_NODE_DEPTH = 8
const NODE_TYPES: NodeType[] = ['PHASE', 'MODULE', 'TASK', 'DECISION']
const ACTION_STATUSES: ActionStatus[] = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED']

type ActionNode = Extract<Node, { type: 'TASK' | 'DECISION' }>
type ContainerNode = Extract<Node, { type: 'PHASE' | 'MODULE' }>

interface LoadedAggregate {
  project: Project
  nodes: Node[]
}

function isActionNode(node: Node): node is ActionNode {
  return node.type === 'TASK' || node.type === 'DECISION'
}

function isContainerNode(node: Node): node is ContainerNode {
  return node.type === 'PHASE' || node.type === 'MODULE'
}

function normalizedTitle(title: string): string {
  const value = title.trim()
  if (value.length === 0) {
    throw new Error('节点名称不能为空。')
  }
  if (value.length > NODE_TITLE_LIMIT) {
    throw new Error(`节点名称不能超过 ${NODE_TITLE_LIMIT} 个字符。`)
  }
  return value
}

function normalizedRequiredText(value: string | undefined, label: string, limit: number): string {
  const normalized = value?.trim() ?? ''
  if (normalized.length === 0) {
    throw new Error(`${label}不能为空。`)
  }
  if (normalized.length > limit) {
    throw new Error(`${label}不能超过 ${limit} 个字符。`)
  }
  return normalized
}

function normalizedOptionalText(value: string, label: string, limit: number): string | null {
  if (typeof value !== 'string') {
    throw new Error(`${label}格式无效。`)
  }
  const normalized = value.trim()
  if (normalized.length > limit) {
    throw new Error(`${label}不能超过 ${limit} 个字符。`)
  }
  return normalized.length > 0 ? normalized : null
}

function allowedTransition(from: ActionStatus, to: ActionStatus): boolean {
  if (from === to) {
    return true
  }

  const transitions: Record<ActionStatus, ActionStatus[]> = {
    NOT_STARTED: ['IN_PROGRESS', 'BLOCKED', 'COMPLETED'],
    IN_PROGRESS: ['NOT_STARTED', 'BLOCKED', 'COMPLETED'],
    BLOCKED: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'],
    COMPLETED: ['NOT_STARTED', 'IN_PROGRESS']
  }

  return transitions[from].includes(to)
}

export class NodeService {
  constructor(private readonly repository: ProjectRepository) {}

  async create(input: CreateNodeInput): Promise<NodeCommandResult> {
    const { project, nodes } = await this.loadWritable(input.projectId, input.expectedRevision)
    if (!NODE_TYPES.includes(input.type)) {
      throw new Error('节点类型无效。')
    }
    if (input.parentId !== null && typeof input.parentId !== 'string') {
      throw new Error('父节点标识无效。')
    }
    const title = normalizedTitle(input.title)
    const parent = input.parentId ? this.requireNode(nodes, input.parentId) : null
    this.assertLegalParent(input.type, parent)

    const depth = parent ? this.depthOf(parent, nodes) + 1 : 1
    if (depth > MAX_NODE_DEPTH) {
      throw new Error(`节点层级不能超过 ${MAX_NODE_DEPTH} 层。`)
    }

    const now = Date.now()
    const siblingCount = nodes.filter((node) => node.parentId === input.parentId).length
    const common = {
      id: randomUUID(),
      projectId: project.id,
      title,
      description: null,
      checklistItems: [],
      outputs: [],
      definitionOfDone: null,
      notes: null,
      sortOrder: siblingCount,
      createdAt: now,
      updatedAt: now
    }

    let node: Node
    if (input.type === 'PHASE') {
      node = { ...common, type: 'PHASE', parentId: null, actionStatus: null }
    } else if (input.type === 'MODULE') {
      node = { ...common, type: 'MODULE', parentId: this.requiredParentId(parent), actionStatus: null }
    } else if (input.type === 'TASK') {
      node = {
        ...common,
        type: 'TASK',
        parentId: this.requiredParentId(parent),
        actionStatus: 'NOT_STARTED',
        blockedReason: null,
        startedAt: null,
        completedAt: null,
        decisionResult: null,
        decisionResultUpdatedAt: null
      }
    } else {
      node = {
        ...common,
        type: 'DECISION',
        parentId: this.requiredParentId(parent),
        actionStatus: 'NOT_STARTED',
        blockedReason: null,
        startedAt: null,
        completedAt: null,
        decisionResult: null,
        decisionResultUpdatedAt: null
      }
    }

    const nextProject = this.updatedProject(project, now)
    const nextNodes = [...nodes, node]
    await this.repository.saveAggregate(nextProject, nextNodes)
    return this.result(nextProject, nextNodes, node.id)
  }

  async update(input: UpdateNodeInput): Promise<NodeCommandResult> {
    const loaded = await this.loadWritable(input.projectId, input.expectedRevision)
    return this.updateLoaded(input, loaded)
  }

  async updateFromAggregate(
    input: UpdateNodeInput,
    aggregate: { project: Project; nodes: NodeDTO[] }
  ): Promise<NodeCommandResult> {
    this.assertWritableProject(aggregate.project, input.projectId, input.expectedRevision)
    const nodes = aggregate.nodes.map(toDomainNode)
    return this.updateLoaded(input, { project: aggregate.project, nodes })
  }

  private async updateLoaded(input: UpdateNodeInput, loaded: LoadedAggregate): Promise<NodeCommandResult> {
    const { project, nodes } = loaded
    if (input.actionStatus !== undefined && !ACTION_STATUSES.includes(input.actionStatus)) {
      throw new Error('节点状态无效。')
    }
    const currentNode = this.requireNode(nodes, input.nodeId)
    const title = normalizedTitle(input.title)
    const now = Date.now()
    const detailFields = this.updatedDetailFields(currentNode, input, now)
    let nextNodes = [...nodes]

    if (isContainerNode(currentNode)) {
      if (input.actionStatus !== undefined) {
        throw new Error('阶段和模块 状态由子节点自动计算。')
      }
      nextNodes = nextNodes.map((node) =>
        node.id === currentNode.id
          ? { ...node, ...detailFields, title, updatedAt: now }
          : node
      )
    } else {
      const targetStatus = input.actionStatus ?? currentNode.actionStatus
      if (!allowedTransition(currentNode.actionStatus, targetStatus)) {
        throw new Error('不允许执行该节点状态转换。')
      }

      if (targetStatus === 'IN_PROGRESS') {
        const otherCurrent = nextNodes.find(
          (node): node is ActionNode =>
            isActionNode(node) &&
            node.id !== currentNode.id &&
            node.actionStatus === 'IN_PROGRESS'
        )
        if (otherCurrent && !input.replaceCurrentNode) {
          throw new Error(`项目已有 当前节点：${otherCurrent.title}。`)
        }
        if (otherCurrent) {
          nextNodes = nextNodes.map((node): Node => {
            if (node.id !== otherCurrent.id || !isActionNode(node)) {
              return node
            }

            return {
              ...node,
              actionStatus: 'NOT_STARTED',
              blockedReason: null,
              completedAt: null,
              updatedAt: now
            }
          })
        }
      }

      const nextAction = {
        ...this.updateActionNode(currentNode, title, targetStatus, input, now),
        ...detailFields
      }
      nextNodes = nextNodes.map((node) => (node.id === currentNode.id ? nextAction : node))
    }

    const nextProject = this.updatedProject(project, now)
    const changedNodes = nextNodes.filter((node, index) => node !== nodes[index])
    await this.repository.saveNodeChanges(nextProject, changedNodes)
    const result = this.result(nextProject, nextNodes, currentNode.id)
    return result
  }

  async delete(input: DeleteNodeInput): Promise<NodeCommandResult> {
    const { project, nodes } = await this.loadWritable(input.projectId, input.expectedRevision)
    const target = this.requireNode(nodes, input.nodeId)
    const removedIds = this.descendantIds(target.id, nodes)
    removedIds.add(target.id)
    const now = Date.now()
    const remaining = nodes.filter((node) => !removedIds.has(node.id))
    const reordered = this.reorderSiblings(remaining, target.parentId, now)
    const nextProject = this.updatedProject(project, now)

    await this.repository.saveAggregate(nextProject, reordered)
    return this.result(nextProject, reordered, target.parentId ?? project.id)
  }

  async move(input: MoveNodeInput): Promise<NodeCommandResult> {
    const { project, nodes } = await this.loadWritable(input.projectId, input.expectedRevision)
    if (input.direction !== 'UP' && input.direction !== 'DOWN') {
      throw new Error('排序方向无效。')
    }
    const target = this.requireNode(nodes, input.nodeId)
    const siblings = nodes
      .filter((node) => node.parentId === target.parentId)
      .sort((left, right) => left.sortOrder - right.sortOrder)
    const currentIndex = siblings.findIndex((node) => node.id === target.id)
    const nextIndex = input.direction === 'UP' ? currentIndex - 1 : currentIndex + 1

    if (nextIndex < 0 || nextIndex >= siblings.length) {
      throw new Error(input.direction === 'UP' ? '节点已经位于最上方。' : '节点已经位于最下方。')
    }

    const swapTarget = siblings[nextIndex]
    if (!swapTarget) {
      throw new Error('无法找到相邻节点。')
    }

    const now = Date.now()
    const nextNodes = nodes.map((node) => {
      if (node.id === target.id) {
        return { ...node, sortOrder: swapTarget.sortOrder, updatedAt: now }
      }
      if (node.id === swapTarget.id) {
        return { ...node, sortOrder: target.sortOrder, updatedAt: now }
      }
      return node
    })
    const nextProject = this.updatedProject(project, now)

    await this.repository.saveAggregate(nextProject, nextNodes)
    return this.result(nextProject, nextNodes, target.id)
  }

  async setCurrent(input: SetCurrentNodeInput): Promise<NodeCommandResult> {
    const { nodes } = await this.loadWritable(input.projectId, input.expectedRevision)
    const target = this.requireNode(nodes, input.nodeId)
    if (!isActionNode(target)) {
      throw new Error('只有 任务或决策 可以设为 当前节点。')
    }
    if (target.actionStatus === 'COMPLETED') {
      throw new Error('已完成节点必须先重新开启。')
    }
    if (target.actionStatus === 'IN_PROGRESS') {
      throw new Error('该节点已经是 当前节点。')
    }

    return this.update({
      projectId: input.projectId,
      expectedRevision: input.expectedRevision,
      nodeId: input.nodeId,
      title: target.title,
      actionStatus: 'IN_PROGRESS',
      replaceCurrentNode: input.replaceCurrentNode
    })
  }

  private async loadWritable(projectId: string, expectedRevision: number): Promise<LoadedAggregate> {
    if (typeof projectId !== 'string' || projectId.length === 0) {
      throw new Error('项目标识无效。')
    }
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
      throw new Error('项目版本无效。')
    }
    const project = await this.repository.findById(projectId)
    if (!project) {
      throw new Error('项目不存在或已被删除。')
    }
    this.assertWritableProject(project, projectId, expectedRevision)

    return { project, nodes: await this.repository.listNodes(projectId) }
  }

  private assertWritableProject(project: Project, projectId: string, expectedRevision: number): void {
    if (project.id !== projectId) throw new Error('项目标识无效。')
    if (project.status !== 'ACTIVE') throw new Error('只有进行中的项目可以修改节点。')
    if (project.revision !== expectedRevision) {
      throw new Error('项目已在其他操作中更新，请刷新后重试。')
    }
  }

  private requireNode(nodes: Node[], nodeId: string): Node {
    const node = nodes.find((item) => item.id === nodeId)
    if (!node) {
      throw new Error('节点不存在或已被删除。')
    }
    return node
  }

  private assertLegalParent(type: NodeType, parent: Node | null): void {
    if (type === 'PHASE') {
      if (parent !== null) {
        throw new Error('阶段只能创建在项目下。')
      }
      return
    }

    if (!parent || !isContainerNode(parent)) {
      throw new Error(`该类型节点只能创建在阶段或模块下。`)
    }
  }

  private requiredParentId(parent: Node | null): string {
    if (!parent) {
      throw new Error('该节点类型必须选择 阶段或模块 作为父级。')
    }
    return parent.id
  }

  private depthOf(node: Node, nodes: Node[]): number {
    let depth = 1
    let parentId = node.parentId
    const visited = new Set([node.id])

    while (parentId) {
      if (visited.has(parentId)) {
        throw new Error('项目节点结构存在循环。')
      }
      visited.add(parentId)
      const parent = this.requireNode(nodes, parentId)
      depth += 1
      parentId = parent.parentId
    }

    return depth
  }

  private updateActionNode(
    node: ActionNode,
    title: string,
    targetStatus: ActionStatus,
    input: UpdateNodeInput,
    now: number
  ): ActionNode {
    const blockedReason =
      targetStatus === 'BLOCKED'
        ? normalizedRequiredText(input.blockedReason ?? node.blockedReason ?? undefined, '阻塞原因', BLOCKED_REASON_LIMIT)
        : null
    const completedAt = targetStatus === 'COMPLETED' ? now : null
    const startedAt = targetStatus === 'IN_PROGRESS' ? now : node.startedAt

    if (node.type === 'TASK') {
      return {
        ...node,
        title,
        actionStatus: targetStatus,
        blockedReason,
        startedAt,
        completedAt,
        updatedAt: now
      }
    }

    const decisionResult =
      targetStatus === 'COMPLETED'
        ? normalizedRequiredText(
            input.decisionResult ?? node.decisionResult ?? undefined,
            '决策结果',
            DECISION_RESULT_LIMIT
          )
        : node.decisionResult

    return {
      ...node,
      title,
      actionStatus: targetStatus,
      blockedReason,
      startedAt,
      completedAt,
      decisionResult,
      decisionResultUpdatedAt:
        decisionResult !== node.decisionResult ? now : node.decisionResultUpdatedAt,
      updatedAt: now
    }
  }

  private updatedDetailFields(
    node: Node,
    input: UpdateNodeInput,
    now: number
  ): Pick<Node, 'description' | 'checklistItems' | 'outputs' | 'definitionOfDone' | 'notes'> {
    return {
      description:
        input.description === undefined
          ? node.description
          : normalizedOptionalText(input.description, '节点目标', NODE_GOAL_LIMIT),
      checklistItems:
        input.checklistItems === undefined
          ? node.checklistItems
          : this.normalizedChecklistItems(input.checklistItems, node.checklistItems, now),
      outputs:
        input.outputs === undefined
          ? node.outputs
          : this.normalizedOutputItems(input.outputs, node.outputs, now),
      definitionOfDone:
        input.definitionOfDone === undefined
          ? node.definitionOfDone
          : normalizedOptionalText(
              input.definitionOfDone,
              '完成标准',
              DEFINITION_OF_DONE_LIMIT
            ),
      notes:
        input.notes === undefined
          ? node.notes
          : normalizedOptionalText(input.notes, '备注', NOTES_LIMIT)
    }
  }

  private normalizedChecklistItems(
    items: NodeChecklistItemInput[],
    existingItems: NodeChecklistItem[],
    now: number
  ): NodeChecklistItem[] {
    if (!Array.isArray(items)) {
      throw new Error('任务清单格式无效。')
    }
    if (items.length > CHECKLIST_ITEM_LIMIT) {
      throw new Error(`任务清单不能超过 ${CHECKLIST_ITEM_LIMIT} 项。`)
    }

    const existingById = new Map(existingItems.map((item) => [item.id, item]))
    const usedIds = new Set<string>()

    return items.map((item) => {
      if (!item || typeof item !== 'object') {
        throw new Error('任务清单项格式无效。')
      }
      const title = normalizedRequiredText(item.title, '任务清单项', CHECKLIST_TITLE_LIMIT)
      if (typeof item.isCompleted !== 'boolean') {
        throw new Error('任务清单完成状态无效。')
      }
      if (item.id !== null && (typeof item.id !== 'string' || item.id.length === 0)) {
        throw new Error('任务清单项标识无效。')
      }

      const existing = item.id ? existingById.get(item.id) : undefined
      if (item.id && !existing) {
        throw new Error('任务清单项不存在或已被删除。')
      }
      const id = existing?.id ?? randomUUID()
      if (usedIds.has(id)) {
        throw new Error('任务清单包含重复项目。')
      }
      usedIds.add(id)
      const isChanged =
        !existing || existing.title !== title || existing.isCompleted !== item.isCompleted

      return {
        id,
        title,
        isCompleted: item.isCompleted,
        createdAt: existing?.createdAt ?? now,
        updatedAt: isChanged ? now : (existing?.updatedAt ?? now)
      }
    })
  }

  private normalizedOutputItems(
    items: NodeOutputItemInput[],
    existingItems: NodeOutputItem[],
    now: number
  ): NodeOutputItem[] {
    if (!Array.isArray(items)) {
      throw new Error('产出列表格式无效。')
    }
    if (items.length > OUTPUT_ITEM_LIMIT) {
      throw new Error(`产出列表不能超过 ${OUTPUT_ITEM_LIMIT} 项。`)
    }

    const existingById = new Map(existingItems.map((item) => [item.id, item]))
    const usedIds = new Set<string>()

    return items.map((item) => {
      if (!item || typeof item !== 'object') {
        throw new Error('产出项格式无效。')
      }
      const title = normalizedRequiredText(item.title, '产出项', OUTPUT_TITLE_LIMIT)
      if (item.id !== null && (typeof item.id !== 'string' || item.id.length === 0)) {
        throw new Error('产出项标识无效。')
      }

      const existing = item.id ? existingById.get(item.id) : undefined
      if (item.id && !existing) {
        throw new Error('产出项不存在或已被删除。')
      }
      const id = existing?.id ?? randomUUID()
      if (usedIds.has(id)) {
        throw new Error('产出列表包含重复项目。')
      }
      usedIds.add(id)
      const isChanged = !existing || existing.title !== title

      return {
        id,
        title,
        createdAt: existing?.createdAt ?? now,
        updatedAt: isChanged ? now : (existing?.updatedAt ?? now)
      }
    })
  }

  private descendantIds(nodeId: string, nodes: Node[]): Set<string> {
    const descendants = new Set<string>()
    const pending = nodes.filter((node) => node.parentId === nodeId).map((node) => node.id)

    while (pending.length > 0) {
      const descendantId = pending.pop()
      if (!descendantId || descendants.has(descendantId)) {
        continue
      }
      descendants.add(descendantId)
      pending.push(...nodes.filter((node) => node.parentId === descendantId).map((node) => node.id))
    }

    return descendants
  }

  private reorderSiblings(nodes: Node[], parentId: string | null, now: number): Node[] {
    const orderedIds = nodes
      .filter((node) => node.parentId === parentId)
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((node) => node.id)
    const orderById = new Map(orderedIds.map((id, index) => [id, index]))

    return nodes.map((node) => {
      const sortOrder = orderById.get(node.id)
      return sortOrder === undefined || sortOrder === node.sortOrder
        ? node
        : { ...node, sortOrder, updatedAt: now }
    })
  }

  private updatedProject(project: Project, now: number): Project {
    return { ...project, revision: project.revision + 1, updatedAt: now }
  }

  private result(project: Project, nodes: Node[], selectedNodeId: string): NodeCommandResult {
    return {
      aggregate: toProjectAggregate(project, nodes),
      selectedNodeId
    }
  }
}

function toDomainNode(node: NodeDTO): Node {
  const { containerStatus: _containerStatus, ...domainNode } = node
  return domainNode
}

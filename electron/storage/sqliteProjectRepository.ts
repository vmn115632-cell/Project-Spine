import type Database from 'better-sqlite3'

import type {
  ActionStatus,
  Node,
  NodeChecklistItem,
  NodeOutputItem,
  NodeType
} from '../../src/models/node'
import type { Project, ProjectStatus } from '../../src/models/project'
import type { SqliteStorage } from './sqlite/sqliteStorage'
import type { ProjectRepository } from './projectRepository'

interface ProjectRow {
  id: string
  name: string
  goal: string | null
  status: string
  is_starred: number
  revision: number
  archived_from_status: string | null
  created_at: number
  updated_at: number
  last_completed_at: number | null
  last_archived_at: number | null
}

interface NodeRow {
  id: string
  project_id: string
  parent_id: string | null
  type: string
  title: string
  description: string | null
  checklist_items_json: string
  outputs_json: string
  definition_of_done: string | null
  notes: string | null
  sort_order: number
  action_status: string | null
  blocked_reason: string | null
  started_at: number | null
  completed_at: number | null
  decision_result: string | null
  decision_result_updated_at: number | null
  created_at: number
  updated_at: number
}

const PROJECT_STATUSES = new Set<ProjectStatus>(['ACTIVE', 'COMPLETED', 'ARCHIVED'])
const ACTION_STATUSES = new Set<ActionStatus>([
  'NOT_STARTED',
  'IN_PROGRESS',
  'BLOCKED',
  'COMPLETED'
])
const NODE_TYPES = new Set<NodeType>(['PHASE', 'MODULE', 'TASK', 'DECISION'])

const projectColumns = `
  id, name, goal, status, is_starred, revision, archived_from_status,
  created_at, updated_at, last_completed_at, last_archived_at
`

const nodeColumns = `
  id, project_id, parent_id, type, title, description,
  checklist_items_json, outputs_json, definition_of_done, notes, sort_order,
  action_status, blocked_reason, started_at, completed_at,
  decision_result, decision_result_updated_at, created_at, updated_at
`

const upsertProjectSql = `
  INSERT INTO projects (${projectColumns})
  VALUES (
    @id, @name, @goal, @status, @is_starred, @revision, @archived_from_status,
    @created_at, @updated_at, @last_completed_at, @last_archived_at
  )
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    goal = excluded.goal,
    status = excluded.status,
    is_starred = excluded.is_starred,
    revision = excluded.revision,
    archived_from_status = excluded.archived_from_status,
    created_at = excluded.created_at,
    updated_at = excluded.updated_at,
    last_completed_at = excluded.last_completed_at,
    last_archived_at = excluded.last_archived_at
`

const upsertNodeSql = `
  INSERT INTO nodes (${nodeColumns})
  VALUES (
    @id, @project_id, @parent_id, @type, @title, @description,
    @checklist_items_json, @outputs_json, @definition_of_done, @notes, @sort_order,
    @action_status, @blocked_reason, @started_at, @completed_at,
    @decision_result, @decision_result_updated_at, @created_at, @updated_at
  )
  ON CONFLICT(id) DO UPDATE SET
    project_id = excluded.project_id,
    parent_id = excluded.parent_id,
    type = excluded.type,
    title = excluded.title,
    description = excluded.description,
    checklist_items_json = excluded.checklist_items_json,
    outputs_json = excluded.outputs_json,
    definition_of_done = excluded.definition_of_done,
    notes = excluded.notes,
    sort_order = excluded.sort_order,
    action_status = excluded.action_status,
    blocked_reason = excluded.blocked_reason,
    started_at = excluded.started_at,
    completed_at = excluded.completed_at,
    decision_result = excluded.decision_result,
    decision_result_updated_at = excluded.decision_result_updated_at,
    created_at = excluded.created_at,
    updated_at = excluded.updated_at
`

export class SQLiteProjectRepository implements ProjectRepository {
  constructor(private readonly storage: SqliteStorage) {}

  async list(): Promise<Project[]> {
    return this.storage.read((database) =>
      (database
        .prepare(`SELECT ${projectColumns} FROM projects ORDER BY created_at, id`)
        .all() as ProjectRow[]).map(mapProjectRow)
    )
  }

  async findById(projectId: string): Promise<Project | null> {
    return this.storage.read((database) => {
      const row = database
        .prepare(`SELECT ${projectColumns} FROM projects WHERE id = ?`)
        .get(projectId) as ProjectRow | undefined
      const project = row ? mapProjectRow(row) : null
      return project
    })
  }

  async listAllNodes(): Promise<Node[]> {
    return this.storage.read((database) => {
      const projectIds = database
        .prepare('SELECT id FROM projects ORDER BY created_at, id')
        .pluck()
        .all() as string[]
      const rows = database
        .prepare(`SELECT ${nodeColumns} FROM nodes ORDER BY project_id, parent_id, sort_order, id`)
        .all() as NodeRow[]
      const rowsByProject = new Map<string, NodeRow[]>()

      for (const row of rows) {
        const projectRows = rowsByProject.get(row.project_id) ?? []
        projectRows.push(row)
        rowsByProject.set(row.project_id, projectRows)
      }

      return projectIds.flatMap((projectId) =>
        reconstructNodeOrder(projectId, (rowsByProject.get(projectId) ?? []).map(mapNodeRow))
      )
    })
  }

  async listNodes(projectId: string): Promise<Node[]> {
    return this.storage.read((database) => {
      const rows = database
        .prepare(`SELECT ${nodeColumns} FROM nodes WHERE project_id = ?`)
        .all(projectId) as NodeRow[]
      const nodes = reconstructNodeOrder(projectId, rows.map(mapNodeRow))
      return nodes
    })
  }

  async save(project: Project): Promise<void> {
    this.storage.transaction((database) => {
      upsertProject(database, project)
    })
    this.storage.markDomainWrite()
  }

  async saveAggregate(project: Project, nodes: Node[]): Promise<void> {
    const orderedNodes = reconstructNodeOrder(project.id, nodes)
    this.storage.transaction((database) => {
      upsertProject(database, project)
      database.prepare('DELETE FROM nodes WHERE project_id = ?').run(project.id)
      const insertNode = database.prepare(`
        INSERT INTO nodes (${nodeColumns})
        VALUES (
          @id, @project_id, @parent_id, @type, @title, @description,
          @checklist_items_json, @outputs_json, @definition_of_done, @notes, @sort_order,
          @action_status, @blocked_reason, @started_at, @completed_at,
          @decision_result, @decision_result_updated_at, @created_at, @updated_at
        )
      `)

      for (const node of orderedNodes) {
        insertNode.run(toNodeParameters(node))
      }
    })
    this.storage.markDomainWrite()
  }

  async deleteProject(projectId: string): Promise<void> {
    this.storage.transaction((database) => {
      const result = database.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
      if (result.changes !== 1) throw new Error('项目不存在或已被删除。')
    })
    this.storage.markDomainWrite()
  }

  async saveNodeChanges(project: Project, nodes: Node[]): Promise<void> {
    if (nodes.some((node) => node.projectId !== project.id)) {
      throw new Error('不能保存包含其他项目节点的变更。')
    }
    await this.storage.executeAsyncTransaction([
      { sql: upsertProjectSql, parameters: toProjectParameters(project) },
      ...nodes.map((node) => ({ sql: upsertNodeSql, parameters: toNodeParameters(node) }))
    ])
    this.storage.markDomainWrite()
  }
}

function upsertProject(database: Database.Database, project: Project): void {
  database.prepare(upsertProjectSql).run(toProjectParameters(project))
}

function toProjectParameters(project: Project): Record<string, string | number | null> {
  return {
      id: project.id,
      name: project.name,
      goal: project.goal,
      status: project.status,
      is_starred: project.isStarred ? 1 : 0,
      revision: project.revision,
      archived_from_status: project.archivedFromStatus,
      created_at: project.createdAt,
      updated_at: project.updatedAt,
      last_completed_at: project.lastCompletedAt,
      last_archived_at: project.lastArchivedAt
  }
}

function toNodeParameters(node: Node): Record<string, string | number | null> {
  const isAction = node.type === 'TASK' || node.type === 'DECISION'
  const isDecision = node.type === 'DECISION'

  return {
    id: node.id,
    project_id: node.projectId,
    parent_id: node.parentId,
    type: node.type,
    title: node.title,
    description: node.description,
    checklist_items_json: JSON.stringify(node.checklistItems),
    outputs_json: JSON.stringify(node.outputs),
    definition_of_done: node.definitionOfDone,
    notes: node.notes,
    sort_order: node.sortOrder,
    action_status: isAction ? node.actionStatus : null,
    blocked_reason: isAction ? node.blockedReason : null,
    started_at: isAction ? node.startedAt : null,
    completed_at: isAction ? node.completedAt : null,
    decision_result: isDecision ? node.decisionResult : null,
    decision_result_updated_at: isDecision ? node.decisionResultUpdatedAt : null,
    created_at: node.createdAt,
    updated_at: node.updatedAt
  }
}

function mapProjectRow(row: ProjectRow): Project {
  if (!PROJECT_STATUSES.has(row.status as ProjectStatus)) {
    throw new Error('持久化项目状态无效。')
  }
  if (row.archived_from_status !== null && row.archived_from_status !== 'ACTIVE' && row.archived_from_status !== 'COMPLETED') {
    throw new Error('持久化项目归档状态无效。')
  }

  return {
    id: row.id,
    name: row.name,
    goal: row.goal,
    status: row.status as ProjectStatus,
    isStarred: row.is_starred === 1,
    revision: row.revision,
    archivedFromStatus: row.archived_from_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastCompletedAt: row.last_completed_at,
    lastArchivedAt: row.last_archived_at
  }
}

function mapNodeRow(row: NodeRow): Node {
  if (!NODE_TYPES.has(row.type as NodeType)) {
    throw new Error('持久化节点类型无效。')
  }
  const checklistItems = parseChecklistItems(row.checklist_items_json)
  const outputs = parseOutputItems(row.outputs_json)
  const common = {
    id: row.id,
    projectId: row.project_id,
    parentId: row.parent_id,
    title: row.title,
    description: row.description,
    checklistItems,
    outputs,
    definitionOfDone: row.definition_of_done,
    notes: row.notes,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }

  if (row.type === 'PHASE') {
    if (row.parent_id !== null || row.action_status !== null) {
      throw new Error('持久化阶段节点结构无效。')
    }
    return { ...common, type: 'PHASE', parentId: null, actionStatus: null }
  }
  if (row.type === 'MODULE') {
    if (row.parent_id === null || row.action_status !== null) {
      throw new Error('持久化模块节点结构无效。')
    }
    return { ...common, type: 'MODULE', parentId: row.parent_id, actionStatus: null }
  }
  if (row.parent_id === null || !ACTION_STATUSES.has(row.action_status as ActionStatus)) {
    throw new Error('持久化行动节点状态无效。')
  }

  const action = {
    ...common,
    parentId: row.parent_id,
    actionStatus: row.action_status as ActionStatus,
    blockedReason: row.blocked_reason,
    startedAt: row.started_at,
    completedAt: row.completed_at
  }
  if (row.type === 'TASK') {
    return {
      ...action,
      type: 'TASK',
      decisionResult: null,
      decisionResultUpdatedAt: null
    }
  }
  return {
    ...action,
    type: 'DECISION',
    decisionResult: row.decision_result,
    decisionResultUpdatedAt: row.decision_result_updated_at
  }
}

function parseChecklistItems(source: string): NodeChecklistItem[] {
  const value = parseJsonArray(source, 'Checklist')
  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.isCompleted !== 'boolean' ||
      !isTimestamp(item.createdAt) ||
      !isTimestamp(item.updatedAt)
    ) {
      throw new Error('持久化 Checklist 数据无效。')
    }
    return {
      id: item.id,
      title: item.title,
      isCompleted: item.isCompleted,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    }
  })
}

function parseOutputItems(source: string): NodeOutputItem[] {
  const value = parseJsonArray(source, 'Outputs')
  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.title !== 'string' ||
      !isTimestamp(item.createdAt) ||
      !isTimestamp(item.updatedAt)
    ) {
      throw new Error('持久化 Outputs 数据无效。')
    }
    return {
      id: item.id,
      title: item.title,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    }
  })
}

function parseJsonArray(source: string, label: string): unknown[] {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    throw new Error(`持久化 ${label} JSON 无效。`)
  }
  if (!Array.isArray(value)) {
    throw new Error(`持久化 ${label} 必须是数组。`)
  }
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function reconstructNodeOrder(projectId: string, nodes: readonly Node[]): Node[] {
  const byId = new Map<string, Node>()
  const children = new Map<string | null, Node[]>()

  for (const node of nodes) {
    if (node.projectId !== projectId) {
      throw new Error('不能保存或读取包含其他项目节点的聚合。')
    }
    if (byId.has(node.id)) {
      throw new Error('项目聚合包含重复节点。')
    }
    byId.set(node.id, node)
    const siblings = children.get(node.parentId) ?? []
    siblings.push(node)
    children.set(node.parentId, siblings)
  }

  for (const node of nodes) {
    if (node.type === 'PHASE') {
      if (node.parentId !== null) throw new Error('阶段必须位于项目根级。')
      continue
    }
    if (node.parentId === null) throw new Error('非阶段节点必须拥有父节点。')
    const parent = byId.get(node.parentId)
    if (!parent) throw new Error('项目聚合包含缺失父节点。')
    if (parent.type !== 'PHASE' && parent.type !== 'MODULE') {
      throw new Error('行动节点不能包含子节点。')
    }
  }

  for (const siblings of children.values()) {
    siblings.sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id))
    siblings.forEach((node, index) => {
      if (node.sortOrder !== index) {
        throw new Error('同级节点排序必须从 0 连续。')
      }
    })
  }

  const ordered: Node[] = []
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const visit = (node: Node, depth: number): void => {
    if (depth > 8) throw new Error('项目节点层级不能超过 8 层。')
    if (visiting.has(node.id)) throw new Error('项目节点结构存在循环。')
    if (visited.has(node.id)) throw new Error('项目节点被重复引用。')

    visiting.add(node.id)
    ordered.push(node)
    for (const child of children.get(node.id) ?? []) visit(child, depth + 1)
    visiting.delete(node.id)
    visited.add(node.id)
  }

  for (const root of children.get(null) ?? []) visit(root, 1)
  if (visited.size !== nodes.length) {
    throw new Error('项目节点结构包含循环或不可达节点。')
  }
  return ordered
}

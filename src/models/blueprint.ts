export const PROJECT_BLUEPRINT_IMPORT_CHANNEL = 'project:import-blueprint' as const

export type BlueprintNodeType = 'phase' | 'module' | 'task' | 'decision'
export type BlueprintActionStatus = 'todo' | 'doing' | 'blocked' | 'done'

export interface ProjectBlueprintChecklistItemV01 {
  title: string
  isCompleted?: boolean
}

export interface ProjectBlueprintNodeV01 {
  id?: string
  title: string
  type: BlueprintNodeType
  goal?: string
  status?: BlueprintActionStatus
  blockedReason?: string
  decisionResult?: string
  tasks?: ProjectBlueprintChecklistItemV01[]
  outputs?: string[]
  definitionOfDone?: string
  notes?: string
  children: ProjectBlueprintNodeV01[]
}

export interface ProjectSpineBlueprintV01 {
  schemaVersion: '0.1'
  project: {
    name: string
    description?: string
  }
  nodes: ProjectBlueprintNodeV01[]
}

export interface BlueprintIssue {
  code: string
  path: string
  message: string
}

export interface BlueprintStats {
  nodeCount: number
  phaseCount: number
  maxDepth: number
  missingGoalCount: number
}

export interface BlueprintValidationResult {
  blueprint: ProjectSpineBlueprintV01 | null
  errors: BlueprintIssue[]
  warnings: BlueprintIssue[]
  stats: BlueprintStats
}

export interface ImportProjectBlueprintInput {
  blueprint: ProjectSpineBlueprintV01
}

export interface ProjectBlueprintImportBridge {
  importProjectBlueprint: (
    input: ImportProjectBlueprintInput
  ) => Promise<import('./project').ProjectSummaryDTO>
}

const nodeTypes = new Set<BlueprintNodeType>(['phase', 'module', 'task', 'decision'])
const actionStatuses = new Set<BlueprintActionStatus>(['todo', 'doing', 'blocked', 'done'])
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const topKeys = new Set(['schemaVersion', 'project', 'nodes'])
const projectKeys = new Set(['name', 'description'])
const nodeKeys = new Set([
  'id', 'title', 'type', 'goal', 'status', 'blockedReason', 'decisionResult',
  'tasks', 'outputs', 'definitionOfDone', 'notes', 'children'
])
const taskKeys = new Set(['title', 'isCompleted'])
const hierarchyTypeLabels: Record<'project' | BlueprintNodeType, string> = {
  project: '项目',
  phase: '阶段',
  module: '模块',
  task: '任务',
  decision: '决策'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function addUnknownKeyErrors(
  value: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  path: string,
  errors: BlueprintIssue[]
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      errors.push({ code: 'UNKNOWN_FIELD', path: `${path}.${key}`, message: `不支持字段“${key}”。` })
    }
  }
}

function readRequiredText(
  value: unknown,
  path: string,
  limit: number,
  errors: BlueprintIssue[]
): string {
  if (typeof value !== 'string') {
    errors.push({ code: 'TEXT_REQUIRED', path, message: '必须是文本。' })
    return ''
  }
  const normalized = value.trim()
  if (!normalized) errors.push({ code: 'TEXT_REQUIRED', path, message: '不能为空。' })
  if (normalized.length > limit) errors.push({ code: 'TEXT_TOO_LONG', path, message: `不能超过 ${limit} 个字符。` })
  return normalized
}

function readOptionalText(
  value: unknown,
  path: string,
  limit: number,
  errors: BlueprintIssue[]
): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string') {
    errors.push({ code: 'TEXT_INVALID', path, message: '必须是文本。' })
    return undefined
  }
  const normalized = value.trim()
  if (normalized.length > limit) errors.push({ code: 'TEXT_TOO_LONG', path, message: `不能超过 ${limit} 个字符。` })
  return normalized || undefined
}

function parentAllows(parentType: 'project' | BlueprintNodeType, childType: BlueprintNodeType): boolean {
  if (parentType === 'project') return childType === 'phase'
  if (parentType === 'phase' || parentType === 'module') {
    return childType === 'module' || childType === 'task' || childType === 'decision'
  }
  return false
}

export function validateProjectBlueprint(value: unknown): BlueprintValidationResult {
  const errors: BlueprintIssue[] = []
  const warnings: BlueprintIssue[] = []
  const stats: BlueprintStats = { nodeCount: 0, phaseCount: 0, maxDepth: 0, missingGoalCount: 0 }
  const identities = new Set<string>()
  let doingCount = 0
  let emptyPhaseCount = 0

  if (!isRecord(value)) {
    return {
      blueprint: null,
      errors: [{ code: 'ROOT_INVALID', path: '$', message: '脉络蓝图顶层必须是 JSON 对象。' }],
      warnings,
      stats
    }
  }
  addUnknownKeyErrors(value, topKeys, '$', errors)
  if (value.schemaVersion !== '0.1') {
    errors.push({ code: 'VERSION_INVALID', path: '$.schemaVersion', message: 'schemaVersion 必须为“0.1”。' })
  }

  const projectValue = value.project
  let projectName = ''
  let projectDescription: string | undefined
  if (!isRecord(projectValue)) {
    errors.push({ code: 'PROJECT_INVALID', path: '$.project', message: 'project 必须是对象。' })
  } else {
    addUnknownKeyErrors(projectValue, projectKeys, '$.project', errors)
    projectName = readRequiredText(projectValue.name, '$.project.name', 80, errors)
    projectDescription = readOptionalText(projectValue.description, '$.project.description', 500, errors)
    if (!projectDescription) {
      warnings.push({ code: 'PROJECT_DESCRIPTION_MISSING', path: '$.project.description', message: '项目描述为空。' })
    }
  }

  const parseNode = (
    raw: unknown,
    path: string,
    depth: number,
    parentType: 'project' | BlueprintNodeType
  ): ProjectBlueprintNodeV01 | null => {
    stats.nodeCount += 1
    stats.maxDepth = Math.max(stats.maxDepth, depth)
    if (stats.nodeCount > 500) {
      if (!errors.some((issue) => issue.code === 'NODE_LIMIT')) {
        errors.push({ code: 'NODE_LIMIT', path: '$.nodes', message: '单个脉络蓝图不能超过 500 个节点。' })
      }
    }
    if (depth > 8 && !errors.some((issue) => issue.code === 'DEPTH_LIMIT')) {
      errors.push({ code: 'DEPTH_LIMIT', path, message: '项目下的节点层级不能超过 8 层。' })
    }
    if (!isRecord(raw)) {
      errors.push({ code: 'NODE_INVALID', path, message: '节点必须是对象。' })
      return null
    }
    addUnknownKeyErrors(raw, nodeKeys, path, errors)

    let identity: string | undefined
    if (raw.id !== undefined) {
      if (typeof raw.id !== 'string' || !idPattern.test(raw.id)) {
        errors.push({ code: 'IDENTITY_INVALID', path: `${path}.id`, message: 'id 必须是 1–64 位字母、数字、点、下划线或连字符，并以字母或数字开头。' })
      } else {
        identity = raw.id
        if (identities.has(identity)) {
          errors.push({ code: 'IDENTITY_DUPLICATE', path: `${path}.id`, message: `id“${identity}”重复。` })
        }
        identities.add(identity)
      }
    }

    const title = readRequiredText(raw.title, `${path}.title`, 120, errors)
    const type = typeof raw.type === 'string' && nodeTypes.has(raw.type as BlueprintNodeType)
      ? raw.type as BlueprintNodeType
      : null
    if (!type) {
      errors.push({ code: 'NODE_TYPE_INVALID', path: `${path}.type`, message: 'type 必须是阶段（phase）、模块（module）、任务（task）或决策（decision）。' })
    } else {
      if (type === 'phase') stats.phaseCount += 1
      if (!parentAllows(parentType, type)) {
        errors.push({
          code: 'HIERARCHY_INVALID',
          path: `${path}.type`,
          message: `${hierarchyTypeLabels[parentType]}下不能包含${hierarchyTypeLabels[type]}。`
        })
      }
    }

    const goal = readOptionalText(raw.goal, `${path}.goal`, 1000, errors)
    if (!goal) stats.missingGoalCount += 1
    const blockedReason = readOptionalText(raw.blockedReason, `${path}.blockedReason`, 500, errors)
    const decisionResult = readOptionalText(raw.decisionResult, `${path}.decisionResult`, 1000, errors)
    const definitionOfDone = readOptionalText(raw.definitionOfDone, `${path}.definitionOfDone`, 2000, errors)
    const notes = readOptionalText(raw.notes, `${path}.notes`, 5000, errors)

    let status: BlueprintActionStatus | undefined
    if (raw.status !== undefined) {
      if (type === 'phase' || type === 'module') {
        errors.push({ code: 'CONTAINER_STATUS_FORBIDDEN', path: `${path}.status`, message: '阶段与模块的状态由子节点派生，不能导入 status 字段。' })
      } else if (typeof raw.status !== 'string' || !actionStatuses.has(raw.status as BlueprintActionStatus)) {
        errors.push({ code: 'STATUS_INVALID', path: `${path}.status`, message: 'status 必须是待开始（todo）、进行中（doing）、受阻（blocked）或已完成（done）。' })
      } else {
        status = raw.status as BlueprintActionStatus
      }
    }
    if ((type === 'task' || type === 'decision') && !status) status = 'todo'
    if (status === 'doing') doingCount += 1
    if (status === 'blocked' && !blockedReason) {
      errors.push({ code: 'BLOCKED_REASON_REQUIRED', path: `${path}.blockedReason`, message: '阻塞节点必须提供 blockedReason 字段。' })
    }
    if (blockedReason && status !== 'blocked') {
      errors.push({ code: 'BLOCKED_REASON_FORBIDDEN', path: `${path}.blockedReason`, message: 'blockedReason 字段仅允许用于阻塞节点。' })
    }
    if (type === 'decision' && status === 'done' && !decisionResult) {
      errors.push({ code: 'DECISION_RESULT_REQUIRED', path: `${path}.decisionResult`, message: '已完成的决策节点必须提供 decisionResult 字段。' })
    }
    if (type !== 'decision' && raw.decisionResult !== undefined) {
      errors.push({ code: 'DECISION_RESULT_FORBIDDEN', path: `${path}.decisionResult`, message: 'decisionResult 字段仅允许用于决策节点。' })
    }

    const tasks: ProjectBlueprintChecklistItemV01[] = []
    if (raw.tasks !== undefined) {
      if (!Array.isArray(raw.tasks)) {
        errors.push({ code: 'TASKS_INVALID', path: `${path}.tasks`, message: 'tasks 必须是数组。' })
      } else {
        if (raw.tasks.length > 100) errors.push({ code: 'TASK_LIMIT', path: `${path}.tasks`, message: '单个节点最多包含 100 条清单任务。' })
        raw.tasks.forEach((task, index) => {
          const taskPath = `${path}.tasks[${index}]`
          if (!isRecord(task)) {
            errors.push({ code: 'TASK_INVALID', path: taskPath, message: '清单任务必须是对象。' })
            return
          }
          addUnknownKeyErrors(task, taskKeys, taskPath, errors)
          const taskTitle = readRequiredText(task.title, `${taskPath}.title`, 200, errors)
          if (task.isCompleted !== undefined && typeof task.isCompleted !== 'boolean') {
            errors.push({ code: 'TASK_COMPLETION_INVALID', path: `${taskPath}.isCompleted`, message: 'isCompleted 必须是 true 或 false。' })
          }
          tasks.push({ title: taskTitle, isCompleted: task.isCompleted === true })
        })
      }
    }

    const outputs: string[] = []
    if (raw.outputs !== undefined) {
      if (!Array.isArray(raw.outputs)) {
        errors.push({ code: 'OUTPUTS_INVALID', path: `${path}.outputs`, message: 'outputs 必须是文本数组。' })
      } else {
        if (raw.outputs.length > 50) errors.push({ code: 'OUTPUT_LIMIT', path: `${path}.outputs`, message: '单个节点最多包含 50 条产出。' })
        raw.outputs.forEach((output, index) => {
          outputs.push(readRequiredText(output, `${path}.outputs[${index}]`, 500, errors))
        })
      }
    }

    const rawChildren = raw.children === undefined ? [] : raw.children
    const children: ProjectBlueprintNodeV01[] = []
    if (!Array.isArray(rawChildren)) {
      errors.push({ code: 'CHILDREN_INVALID', path: `${path}.children`, message: 'children 必须是数组。' })
    } else {
      if (depth < 8) {
        rawChildren.forEach((child, index) => {
          const parsed = parseNode(child, `${path}.children[${index}]`, depth + 1, type ?? 'task')
          if (parsed) children.push(parsed)
        })
      } else if (rawChildren.length > 0) {
        errors.push({ code: 'DEPTH_LIMIT', path: `${path}.children`, message: '项目下的节点层级不能超过 8 层。' })
      }
      if ((type === 'task' || type === 'decision') && rawChildren.length > 0) {
        errors.push({ code: 'LEAF_CHILDREN_FORBIDDEN', path: `${path}.children`, message: '任务与决策必须是叶子节点。' })
      }
    }

    if (!type) return null
    return {
      ...(identity ? { id: identity } : {}), title, type,
      ...(goal ? { goal } : {}), ...(status ? { status } : {}),
      ...(blockedReason ? { blockedReason } : {}),
      ...(decisionResult ? { decisionResult } : {}),
      ...(tasks.length ? { tasks } : {}), ...(outputs.length ? { outputs } : {}),
      ...(definitionOfDone ? { definitionOfDone } : {}), ...(notes ? { notes } : {}), children
    }
  }

  const nodes: ProjectBlueprintNodeV01[] = []
  if (!Array.isArray(value.nodes)) {
    errors.push({ code: 'NODES_INVALID', path: '$.nodes', message: 'nodes 必须是数组。' })
  } else {
    value.nodes.forEach((node, index) => {
      const parsed = parseNode(node, `$.nodes[${index}]`, 1, 'project')
      if (parsed) nodes.push(parsed)
    })
  }

  if (doingCount > 1) {
    errors.push({ code: 'CURRENT_NOT_UNIQUE', path: '$.nodes', message: '最多只能有一个进行中（status=doing）节点。' })
  }
  if (stats.missingGoalCount > 0) {
    warnings.push({ code: 'NODE_GOAL_MISSING', path: '$.nodes', message: `${stats.missingGoalCount} 个节点缺少目标。` })
  }
  const hasAction = (node: ProjectBlueprintNodeV01): boolean =>
    node.type === 'task' || node.type === 'decision' || node.children.some(hasAction)
  emptyPhaseCount = nodes.filter((node) => node.type === 'phase' && !hasAction(node)).length
  if (emptyPhaseCount > 0) {
    warnings.push({ code: 'EMPTY_PHASE', path: '$.nodes', message: `${emptyPhaseCount} 个阶段没有行动节点。` })
  }
  if (stats.nodeCount === 0) {
    warnings.push({ code: 'EMPTY_BLUEPRINT', path: '$.nodes', message: '脉络蓝图没有节点，将创建空项目。' })
  }

  const blueprint: ProjectSpineBlueprintV01 | null = errors.length === 0
    ? {
        schemaVersion: '0.1',
        project: { name: projectName, ...(projectDescription ? { description: projectDescription } : {}) },
        nodes
      }
    : null
  return { blueprint, errors, warnings, stats }
}

export function parseProjectBlueprintJson(source: string): BlueprintValidationResult {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    return {
      blueprint: null,
      errors: [{ code: 'JSON_PARSE_ERROR', path: '$', message: 'JSON 格式不正确，请检查逗号、引号和括号。' }],
      warnings: [],
      stats: { nodeCount: 0, phaseCount: 0, maxDepth: 0, missingGoalCount: 0 }
    }
  }
  return validateProjectBlueprint(value)
}

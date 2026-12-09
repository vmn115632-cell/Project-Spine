import type { Project, ProjectNodeSummary } from './project'

export const PROJECT_AGGREGATE_CHANNEL = 'project:get-aggregate'
export const NODE_CREATE_CHANNEL = 'node:create'
export const NODE_UPDATE_CHANNEL = 'node:update'
export const NODE_DELETE_CHANNEL = 'node:delete'
export const NODE_MOVE_CHANNEL = 'node:move'
export const NODE_SET_CURRENT_CHANNEL = 'node:set-current'
export const PROJECT_AGGREGATE_CHANGED_CHANNEL = 'project:aggregate-changed'

export type NodeType = 'PHASE' | 'MODULE' | 'TASK' | 'DECISION'
export type ActionStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED'
export type ContainerStatus = 'EMPTY' | 'NOT_STARTED' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED'

export interface NodeChecklistItem {
  id: string
  title: string
  isCompleted: boolean
  createdAt: number
  updatedAt: number
}

export interface NodeOutputItem {
  id: string
  title: string
  createdAt: number
  updatedAt: number
}

export interface NodeChecklistItemInput {
  id: string | null
  title: string
  isCompleted: boolean
}

export interface NodeOutputItemInput {
  id: string | null
  title: string
}

interface NodeBase {
  id: string
  projectId: string
  parentId: string | null
  title: string
  description: string | null
  checklistItems: NodeChecklistItem[]
  outputs: NodeOutputItem[]
  definitionOfDone: string | null
  notes: string | null
  sortOrder: number
  createdAt: number
  updatedAt: number
}

export interface PhaseNode extends NodeBase {
  type: 'PHASE'
  parentId: null
  actionStatus: null
}

export interface ModuleNode extends NodeBase {
  type: 'MODULE'
  parentId: string
  actionStatus: null
}

interface ActionNodeBase extends NodeBase {
  type: 'TASK' | 'DECISION'
  parentId: string
  actionStatus: ActionStatus
  blockedReason: string | null
  startedAt: number | null
  completedAt: number | null
}

export interface TaskNode extends ActionNodeBase {
  type: 'TASK'
  decisionResult: null
  decisionResultUpdatedAt: null
}

export interface DecisionNode extends ActionNodeBase {
  type: 'DECISION'
  decisionResult: string | null
  decisionResultUpdatedAt: number | null
}

export type Node = PhaseNode | ModuleNode | TaskNode | DecisionNode

export type NodeDTO =
  | (PhaseNode & { containerStatus: ContainerStatus })
  | (ModuleNode & { containerStatus: ContainerStatus })
  | (TaskNode & { containerStatus: null })
  | (DecisionNode & { containerStatus: null })

export interface ProjectAggregateDTO {
  project: Project
  nodes: NodeDTO[]
  progressPercent: number
  currentNode: ProjectNodeSummary | null
  nextNode: ProjectNodeSummary | null
  blockedCount: number
}

interface NodeCommandBase {
  projectId: string
  expectedRevision: number
}

export interface CreateNodeInput extends NodeCommandBase {
  parentId: string | null
  type: NodeType
  title: string
}

export interface UpdateNodeInput extends NodeCommandBase {
  nodeId: string
  title: string
  description?: string
  checklistItems?: NodeChecklistItemInput[]
  outputs?: NodeOutputItemInput[]
  definitionOfDone?: string
  notes?: string
  actionStatus?: ActionStatus
  blockedReason?: string
  decisionResult?: string
  replaceCurrentNode: boolean
}

export interface DeleteNodeInput extends NodeCommandBase {
  nodeId: string
}

export interface MoveNodeInput extends NodeCommandBase {
  nodeId: string
  direction: 'UP' | 'DOWN'
}

export interface SetCurrentNodeInput extends NodeCommandBase {
  nodeId: string
  replaceCurrentNode: boolean
}

export interface NodeCommandResult {
  aggregate: ProjectAggregateDTO
  selectedNodeId: string
}

export interface FrameworkBuilderBridge {
  getProjectAggregate: (projectId: string) => Promise<ProjectAggregateDTO>
  createNode: (input: CreateNodeInput) => Promise<NodeCommandResult>
  updateNode: (input: UpdateNodeInput) => Promise<NodeCommandResult>
  deleteNode: (input: DeleteNodeInput) => Promise<NodeCommandResult>
  moveNode: (input: MoveNodeInput) => Promise<NodeCommandResult>
  setCurrentNode: (input: SetCurrentNodeInput) => Promise<NodeCommandResult>
  onProjectAggregateChanged: (
    listener: (aggregate: ProjectAggregateDTO) => void
  ) => () => void
}

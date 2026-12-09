import type {
  ActionStatus,
  ContainerStatus,
  NodeType
} from '../../models/node'
import type { ProjectStatus } from '../../models/project'
import type { TreeItemStatus, TreeItemType } from './treeModel'

export const nodeTypeLabel: Record<TreeItemType, string> = {
  PROJECT: '项目',
  PHASE: '阶段',
  MODULE: '模块',
  TASK: '任务',
  DECISION: '决策'
}

export const nodeStatusLabel: Record<TreeItemStatus, string> = {
  ACTIVE: '进行中',
  ARCHIVED: '已归档',
  EMPTY: '空',
  NOT_STARTED: '未开始',
  IN_PROGRESS: '进行中',
  BLOCKED: '已阻塞',
  COMPLETED: '已完成'
}

export type NodeStatusVisual = 'todo' | 'doing' | 'done' | 'blocked' | 'paused'

export const nodeStatusVisual: Record<
  TreeItemStatus,
  { icon: string; tone: NodeStatusVisual }
> = {
  ACTIVE: { icon: '▶', tone: 'doing' },
  ARCHIVED: { icon: '—', tone: 'paused' },
  EMPTY: { icon: '—', tone: 'paused' },
  NOT_STARTED: { icon: '○', tone: 'todo' },
  IN_PROGRESS: { icon: '▶', tone: 'doing' },
  BLOCKED: { icon: '!', tone: 'blocked' },
  COMPLETED: { icon: '✓', tone: 'done' }
}

export const creatableChildTypes: Record<'PROJECT' | 'PHASE' | 'MODULE', NodeType[]> = {
  PROJECT: ['PHASE'],
  PHASE: ['MODULE', 'TASK', 'DECISION'],
  MODULE: ['MODULE', 'TASK', 'DECISION']
}

export function isContainerType(type: TreeItemType): type is 'PROJECT' | 'PHASE' | 'MODULE' {
  return type === 'PROJECT' || type === 'PHASE' || type === 'MODULE'
}

export function actionStatusOptions(status: ActionStatus): ActionStatus[] {
  const targets: Record<ActionStatus, ActionStatus[]> = {
    NOT_STARTED: ['IN_PROGRESS', 'BLOCKED', 'COMPLETED'],
    IN_PROGRESS: ['NOT_STARTED', 'BLOCKED', 'COMPLETED'],
    BLOCKED: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'],
    COMPLETED: ['NOT_STARTED', 'IN_PROGRESS']
  }

  return [status, ...targets[status]]
}

export type DisplayStatus = ProjectStatus | ContainerStatus | ActionStatus

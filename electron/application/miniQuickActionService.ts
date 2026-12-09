import type {
  NodeCommandResult,
  NodeDTO,
  UpdateNodeInput
} from '../../src/models/node'
import type { MiniQuickActionCommand } from '../../src/models/miniWindow'
import { formatQuickNote } from '../../src/utils/quickNotes'
import type { FrameworkBuilderService } from './frameworkBuilderService'
import type { NodeService } from './nodeService'

const ACTION_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED'] as const

function isActionNode(node: NodeDTO): node is Extract<NodeDTO, { type: 'TASK' | 'DECISION' }> {
  return node.type === 'TASK' || node.type === 'DECISION'
}

function requiredId(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${label}无效。`)
  }
  return value
}

export class MiniQuickActionService {
  private readonly queues = new Map<string, Promise<void>>()

  constructor(
    private readonly frameworkBuilderService: FrameworkBuilderService,
    private readonly nodeService: NodeService,
    private readonly now: () => number = Date.now
  ) {}

  async execute(projectId: string, command: MiniQuickActionCommand): Promise<NodeCommandResult> {
    const previous = this.queues.get(projectId) ?? Promise.resolve()
    let release!: () => void
    const current = new Promise<void>((resolve) => { release = resolve })
    const queued = previous.then(() => current)
    this.queues.set(projectId, queued)
    await previous
    try {
      return await this.executeNow(projectId, command)
    } finally {
      release()
      if (this.queues.get(projectId) === queued) this.queues.delete(projectId)
    }
  }

  private async executeNow(projectId: string, command: MiniQuickActionCommand): Promise<NodeCommandResult> {
    requiredId(projectId, '项目标识')
    if (!command || typeof command !== 'object') {
      throw new Error('快速操作格式无效。')
    }
    if (!Number.isInteger(command.expectedRevision) || command.expectedRevision < 0) {
      throw new Error('项目版本无效。')
    }

    const aggregate = await this.frameworkBuilderService.getProjectAggregate(projectId)
    const nodeId = requiredId(command.nodeId, '节点标识')
    const node = aggregate.nodes.find((item) => item.id === nodeId)
    if (!node) throw new Error('节点不存在或已被删除。')
    if (!isActionNode(node)) throw new Error('快速操作仅支持任务或决策节点。')

    let update: UpdateNodeInput
    if (command.type === 'TOGGLE_CHECKLIST') {
      const itemId = requiredId(command.itemId, '任务清单项标识')
      if (typeof command.isCompleted !== 'boolean') {
        throw new Error('任务清单完成状态无效。')
      }
      if (!node.checklistItems.some((item) => item.id === itemId)) {
        throw new Error('任务清单项不存在或已被删除。')
      }
      update = this.baseUpdate(projectId, command.expectedRevision, node)
      update.checklistItems = node.checklistItems.map((item) => ({
        id: item.id,
        title: item.title,
        isCompleted: item.id === itemId ? command.isCompleted : item.isCompleted
      }))
    } else if (command.type === 'SET_STATUS') {
      if (!(ACTION_STATUSES as readonly unknown[]).includes(command.status)) {
        throw new Error('节点状态无效。')
      }
      update = {
        ...this.baseUpdate(projectId, command.expectedRevision, node),
        actionStatus: command.status,
        blockedReason: command.status === 'BLOCKED' ? command.blockedReason : undefined,
        replaceCurrentNode: command.status === 'IN_PROGRESS',
        decisionResult: node.type === 'DECISION'
          ? command.decisionResult ?? node.decisionResult ?? undefined
          : undefined
      }
    } else if (command.type === 'APPEND_NOTE') {
      if (typeof command.note !== 'string' || command.note.trim().length === 0) {
        throw new Error('快速记录不能为空。')
      }
      const note = formatQuickNote(command.note, this.now())
      update = {
        ...this.baseUpdate(projectId, command.expectedRevision, node),
        notes: node.notes ? `${node.notes}\n${note}` : note
      }
    } else {
      throw new Error('快速操作类型无效。')
    }

    const result = await this.nodeService.updateFromAggregate(update, aggregate)
    return result
  }

  private baseUpdate(
    projectId: string,
    expectedRevision: number,
    node: Extract<NodeDTO, { type: 'TASK' | 'DECISION' }>
  ): UpdateNodeInput {
    return {
      projectId,
      expectedRevision,
      nodeId: node.id,
      title: node.title,
      replaceCurrentNode: false
    }
  }
}

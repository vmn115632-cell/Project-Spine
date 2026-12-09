import assert from 'node:assert/strict'
import test from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { FrameworkBuilderService } from '../electron/application/frameworkBuilderService'
import { MiniQuickActionService } from '../electron/application/miniQuickActionService'
import { NodeService } from '../electron/application/nodeService'
import { InMemoryProjectRepository } from '../electron/storage/inMemoryProjectRepository'
import { MiniQuickActionPopover } from '../src/features/mini-mode/MiniQuickActionPopover'
import type { MiniQuickActionCommand } from '../src/models/miniWindow'
import type { NodeDTO, ProjectAggregateDTO } from '../src/models/node'
import type { Project } from '../src/models/project'
import { frameworkBuilderStore } from '../src/store/frameworkBuilderStore'
import { formatQuickNote, parseQuickNotes } from '../src/utils/quickNotes'

const timestamp = Date.UTC(2026, 8, 16, 12, 0, 0)
const projectId = 'mini-quick-project'

function project(): Project {
  return {
    id: projectId,
    name: 'Mini Quick Actions',
    goal: null,
    status: 'ACTIVE',
    isStarred: false,
    revision: 0,
    archivedFromStatus: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastCompletedAt: null,
    lastArchivedAt: null
  }
}

async function setup(): Promise<{
  repository: InMemoryProjectRepository
  quick: MiniQuickActionService
  nodeService: NodeService
  aggregate: ProjectAggregateDTO
  taskId: string
}> {
  const repository = new InMemoryProjectRepository()
  const nodeService = new NodeService(repository)
  const frameworkService = new FrameworkBuilderService(repository)
  const quick = new MiniQuickActionService(frameworkService, nodeService, () => timestamp)
  await repository.save(project())
  const phase = await nodeService.create({
    projectId, expectedRevision: 0, parentId: null, type: 'PHASE', title: '执行阶段'
  })
  const task = await nodeService.create({
    projectId, expectedRevision: 1, parentId: phase.selectedNodeId, type: 'TASK', title: '验证任务'
  })
  const detailed = await nodeService.update({
    projectId,
    expectedRevision: 2,
    nodeId: task.selectedNodeId,
    title: '验证任务',
    checklistItems: [
      { id: null, title: '核对 Preview 节点', isCompleted: false },
      { id: null, title: '保留当前路径', isCompleted: true }
    ],
    notes: '原备注',
    replaceCurrentNode: false
  })
  return { repository, quick, nodeService, aggregate: detailed.aggregate, taskId: task.selectedNodeId }
}

function actionNode(aggregate: ProjectAggregateDTO, taskId: string): Extract<NodeDTO, { type: 'TASK' | 'DECISION' }> {
  const node = aggregate.nodes.find((item) => item.id === taskId)
  if (!node || (node.type !== 'TASK' && node.type !== 'DECISION')) throw new Error('Action node missing')
  return node
}

test('toggles Checklist both ways without changing Node Status or Project Progress', async () => {
  const { quick, aggregate, taskId } = await setup()
  const task = actionNode(aggregate, taskId)
  const first = task.checklistItems[0]!
  const second = task.checklistItems[1]!

  const completed = await quick.execute(projectId, {
    type: 'TOGGLE_CHECKLIST', expectedRevision: aggregate.project.revision,
    nodeId: taskId, itemId: first.id, isCompleted: true
  })
  assert.equal(actionNode(completed.aggregate, taskId).checklistItems[0]?.isCompleted, true)
  assert.equal(actionNode(completed.aggregate, taskId).actionStatus, 'NOT_STARTED')
  assert.equal(completed.aggregate.progressPercent, 0)

  const reopened = await quick.execute(projectId, {
    type: 'TOGGLE_CHECKLIST', expectedRevision: completed.aggregate.project.revision,
    nodeId: taskId, itemId: second.id, isCompleted: false
  })
  assert.equal(actionNode(reopened.aggregate, taskId).checklistItems[1]?.isCompleted, false)
  assert.equal(actionNode(reopened.aggregate, taskId).actionStatus, 'NOT_STARTED')
  assert.equal(reopened.aggregate.progressPercent, 0)
})

test('reuses the frozen status machine and validates blocked reason', async () => {
  const { quick, repository, aggregate, taskId } = await setup()

  await assert.rejects(
    quick.execute(projectId, {
      type: 'SET_STATUS', expectedRevision: aggregate.project.revision,
      nodeId: taskId, status: 'BLOCKED', blockedReason: '   '
    }),
    /阻塞原因不能为空/
  )
  assert.equal((await repository.findById(projectId))?.revision, aggregate.project.revision)

  const blocked = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: aggregate.project.revision,
    nodeId: taskId, status: 'BLOCKED', blockedReason: '等待环境'
  })
  assert.equal(actionNode(blocked.aggregate, taskId).blockedReason, '等待环境')

  const todo = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: blocked.aggregate.project.revision,
    nodeId: taskId, status: 'NOT_STARTED'
  })
  const doing = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: todo.aggregate.project.revision,
    nodeId: taskId, status: 'IN_PROGRESS'
  })
  assert.equal(doing.aggregate.currentNode?.id, taskId)
  const done = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: doing.aggregate.project.revision,
    nodeId: taskId, status: 'COMPLETED'
  })
  assert.equal(done.aggregate.progressPercent, 100)
  assert.equal(done.aggregate.currentNode, null)
  const reopened = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: done.aggregate.project.revision,
    nodeId: taskId, status: 'NOT_STARTED'
  })
  assert.equal(reopened.aggregate.progressPercent, 0)
})

test('completes a blocked task atomically and reopens done as todo', async () => {
  const { quick, aggregate, taskId } = await setup()
  const blocked = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: aggregate.project.revision,
    nodeId: taskId, status: 'BLOCKED', blockedReason: '等待审批'
  })
  const done = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: blocked.aggregate.project.revision,
    nodeId: taskId, status: 'COMPLETED'
  })
  assert.equal(actionNode(done.aggregate, taskId).actionStatus, 'COMPLETED')
  assert.equal(actionNode(done.aggregate, taskId).blockedReason, null)
  assert.equal(done.aggregate.project.revision, blocked.aggregate.project.revision + 1)
  const reopened = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: done.aggregate.project.revision,
    nodeId: taskId, status: 'NOT_STARTED'
  })
  assert.equal(actionNode(reopened.aggregate, taskId).actionStatus, 'NOT_STARTED')
  assert.equal(reopened.aggregate.currentNode, null)
})

test('reopens done as doing atomically and replaces the previous Current', async () => {
  const { quick, nodeService, aggregate, taskId } = await setup()
  const phaseId = aggregate.nodes.find((node) => node.type === 'PHASE')!.id
  const second = await nodeService.create({
    projectId,
    expectedRevision: aggregate.project.revision,
    parentId: phaseId,
    type: 'TASK',
    title: '旧 Current'
  })
  const current = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: second.aggregate.project.revision,
    nodeId: second.selectedNodeId, status: 'IN_PROGRESS'
  })
  const done = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: current.aggregate.project.revision,
    nodeId: taskId, status: 'COMPLETED'
  })
  const reopened = await quick.execute(projectId, {
    type: 'SET_STATUS', expectedRevision: done.aggregate.project.revision,
    nodeId: taskId, status: 'IN_PROGRESS'
  })
  const actions = reopened.aggregate.nodes.filter((node) => node.type === 'TASK' || node.type === 'DECISION')
  assert.equal(reopened.aggregate.project.revision, done.aggregate.project.revision + 1)
  assert.equal(reopened.aggregate.currentNode?.id, taskId)
  assert.equal(actions.filter((node) => node.actionStatus === 'IN_PROGRESS').length, 1)
  assert.equal(actionNode(reopened.aggregate, second.selectedNodeId).actionStatus, 'NOT_STARTED')
})

test('rejects non-frozen paused status and stale commands without fake success', async () => {
  const { quick, repository, aggregate, taskId } = await setup()
  const paused = {
    type: 'SET_STATUS', expectedRevision: aggregate.project.revision,
    nodeId: taskId, status: 'PAUSED'
  } as unknown as MiniQuickActionCommand
  await assert.rejects(quick.execute(projectId, paused), /节点状态无效/)
  assert.equal((await repository.findById(projectId))?.revision, aggregate.project.revision)

  const saved = await quick.execute(projectId, {
    type: 'APPEND_NOTE', expectedRevision: aggregate.project.revision,
    nodeId: taskId, note: '第一条记录'
  })
  await assert.rejects(
    quick.execute(projectId, {
      type: 'APPEND_NOTE', expectedRevision: aggregate.project.revision,
      nodeId: taskId, note: '过期记录'
    }),
    /项目已在其他操作中更新/
  )
  const nodes = await repository.listNodes(projectId)
  assert.equal(nodes.find((node) => node.id === taskId)?.notes, `原备注\n${formatQuickNote('第一条记录', timestamp)}`)
  assert.equal((await repository.findById(projectId))?.revision, saved.aggregate.project.revision)
})

test('appends Quick Note and preserves the original Notes content', async () => {
  const { quick, aggregate, taskId } = await setup()
  const result = await quick.execute(projectId, {
    type: 'APPEND_NOTE', expectedRevision: aggregate.project.revision,
    nodeId: taskId, note: '  新的执行记录  '
  })
  assert.equal(actionNode(result.aggregate, taskId).notes, `原备注\n${formatQuickNote('新的执行记录', timestamp)}`)
  assert.deepEqual(parseQuickNotes(actionNode(result.aggregate, taskId).notes), [
    { text: '新的执行记录', recordedAt: timestamp, isLegacy: false },
    { text: '原备注', recordedAt: null, isLegacy: true }
  ])
})

test('syncs a committed Mini aggregate into Main while preserving Selected and Expanded state', async () => {
  const { quick, aggregate, taskId } = await setup()
  const phaseId = aggregate.nodes.find((node) => node.type === 'PHASE')!.id
  frameworkBuilderStore.setState({
    projectId,
    aggregate,
    selectedNodeId: taskId,
    expandedNodeIds: [phaseId],
    expandedNodeIdsByProject: { [projectId]: [phaseId] },
    queryStatus: 'ready'
  })
  const result = await quick.execute(projectId, {
    type: 'TOGGLE_CHECKLIST', expectedRevision: aggregate.project.revision,
    nodeId: taskId, itemId: actionNode(aggregate, taskId).checklistItems[0]!.id, isCompleted: true
  })
  frameworkBuilderStore.getState().syncAggregate(result.aggregate)
  const state = frameworkBuilderStore.getState()
  assert.equal(state.aggregate?.project.revision, result.aggregate.project.revision)
  assert.equal(actionNode(state.aggregate!, taskId).checklistItems[0]?.isCompleted, true)
  assert.equal(state.selectedNodeId, taskId)
  assert.ok(state.expandedNodeIds.includes(phaseId))
  assert.equal(state.aggregate?.currentNode, null)
})

test('renders a compact action surface without structural editing or paused controls', async () => {
  const { aggregate, taskId } = await setup()
  const markup = renderToStaticMarkup(
    <MiniQuickActionPopover node={actionNode(aggregate, taskId)}
      expectedRevision={aggregate.project.revision} isCurrent={false}
      onClose={() => undefined} onRun={async () => undefined}
      onOpenInMain={async () => undefined} />
  )
  assert.match(markup, /任务/)
  assert.match(markup, /状态/)
  assert.match(markup, /快速记录/)
  assert.match(markup, /最近记录/)
  assert.match(markup, /原备注/)
  assert.match(markup, /未开始/)
  assert.match(markup, /进行中/)
  assert.match(markup, /已完成/)
  assert.match(markup, /已阻塞/)
  assert.match(markup, /在主界面打开此节点/)
  assert.doesNotMatch(markup, /PAUSED|暂停|新增节点|删除节点|修改目标|关键产出|完成标准/)
})

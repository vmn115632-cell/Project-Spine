import assert from 'node:assert/strict'
import { test } from 'node:test'

import { NodeService } from '../electron/application/nodeService'
import { InMemoryProjectRepository } from '../electron/storage/inMemoryProjectRepository'
import type { Node, NodeCommandResult, NodeType } from '../src/models/node'
import type { Project } from '../src/models/project'

const timestamp = Date.UTC(2026, 8, 14, 14, 0, 0)

function createProject(): Project {
  return {
    id: 'node-service-project',
    name: 'Node Service Test',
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

class TrackingProjectRepository extends InMemoryProjectRepository {
  fullAggregateWrites = 0
  incrementalWriteSizes: number[] = []

  override async saveAggregate(project: Project, nodes: Node[]): Promise<void> {
    this.fullAggregateWrites += 1
    await super.saveAggregate(project, nodes)
  }

  override async saveNodeChanges(project: Project, nodes: Node[]): Promise<void> {
    this.incrementalWriteSizes.push(nodes.length)
    await super.saveNodeChanges(project, nodes)
  }
}

test('persists an ordinary node update without rewriting the full aggregate', async () => {
  const repository = new TrackingProjectRepository()
  const service = new NodeService(repository)
  await repository.save(createProject())
  const phase = await service.create({
    projectId: 'node-service-project', expectedRevision: 0,
    parentId: null, type: 'PHASE', title: '执行阶段'
  })
  const task = await service.create({
    projectId: 'node-service-project', expectedRevision: 1,
    parentId: phase.selectedNodeId, type: 'TASK', title: '普通任务'
  })

  repository.fullAggregateWrites = 0
  repository.incrementalWriteSizes = []
  await service.update({
    projectId: 'node-service-project', expectedRevision: 2,
    nodeId: task.selectedNodeId, title: '普通任务',
    actionStatus: 'COMPLETED', replaceCurrentNode: false
  })

  assert.equal(repository.fullAggregateWrites, 0)
  assert.deepEqual(repository.incrementalWriteSizes, [1])
})

test('creates, edits, sorts and deletes a legal multi-level node tree', async () => {
  const repository = new InMemoryProjectRepository()
  const service = new NodeService(repository)
  await repository.save(createProject())
  let revision = 0

  const create = async (
    parentId: string | null,
    type: NodeType,
    title: string
  ): Promise<NodeCommandResult> => {
    const result = await service.create({
      projectId: 'node-service-project',
      expectedRevision: revision,
      parentId,
      type,
      title
    })
    revision = result.aggregate.project.revision
    return result
  }

  const phase = await create(null, 'PHASE', '实现阶段')
  const phaseId = phase.selectedNodeId
  const module = await create(phaseId, 'MODULE', 'Node System')
  const moduleId = module.selectedNodeId
  const firstTask = await create(moduleId, 'TASK', '第一个任务')
  const firstTaskId = firstTask.selectedNodeId
  const secondTask = await create(moduleId, 'TASK', '第二个任务')
  const secondTaskId = secondTask.selectedNodeId
  const decision = await create(moduleId, 'DECISION', '确认规则')
  const decisionId = decision.selectedNodeId

  await assert.rejects(
    service.create({
      projectId: 'node-service-project',
      expectedRevision: revision,
      parentId: firstTaskId,
      type: 'TASK',
      title: '非法子节点'
    }),
    /只能创建在阶段或模块下/
  )

  const edited = await service.update({
    projectId: 'node-service-project',
    expectedRevision: revision,
    nodeId: firstTaskId,
    title: '已重命名任务',
    actionStatus: 'NOT_STARTED',
    replaceCurrentNode: false
  })
  revision = edited.aggregate.project.revision
  assert.equal(edited.aggregate.nodes.find((node) => node.id === firstTaskId)?.title, '已重命名任务')

  await assert.rejects(
    service.update({
      projectId: 'node-service-project',
      expectedRevision: revision,
      nodeId: decisionId,
      title: '确认规则',
      actionStatus: 'COMPLETED',
      replaceCurrentNode: false
    }),
    /决策结果不能为空/
  )

  const completedDecision = await service.update({
    projectId: 'node-service-project',
    expectedRevision: revision,
    nodeId: decisionId,
    title: '确认规则',
    actionStatus: 'COMPLETED',
    decisionResult: '保持冻结类型。',
    replaceCurrentNode: false
  })
  revision = completedDecision.aggregate.project.revision

  const moved = await service.move({
    projectId: 'node-service-project',
    expectedRevision: revision,
    nodeId: secondTaskId,
    direction: 'UP'
  })
  revision = moved.aggregate.project.revision
  assert.deepEqual(
    moved.aggregate.nodes
      .filter((node) => node.parentId === moduleId)
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((node) => node.id),
    [secondTaskId, firstTaskId, decisionId]
  )

  const deleted = await service.delete({
    projectId: 'node-service-project',
    expectedRevision: revision,
    nodeId: moduleId
  })
  assert.deepEqual(deleted.aggregate.nodes.map((node) => node.id), [phaseId])
  assert.equal(deleted.aggregate.nodes[0]?.containerStatus, 'EMPTY')
  assert.equal(deleted.selectedNodeId, phaseId)
})

test('enforces blocked reason and a single Current Node', async () => {
  const repository = new InMemoryProjectRepository()
  const service = new NodeService(repository)
  await repository.save(createProject())

  const phase = await service.create({
    projectId: 'node-service-project',
    expectedRevision: 0,
    parentId: null,
    type: 'PHASE',
    title: '执行阶段'
  })
  const taskOne = await service.create({
    projectId: 'node-service-project',
    expectedRevision: 1,
    parentId: phase.selectedNodeId,
    type: 'TASK',
    title: '任务一'
  })
  const taskTwo = await service.create({
    projectId: 'node-service-project',
    expectedRevision: 2,
    parentId: phase.selectedNodeId,
    type: 'TASK',
    title: '任务二'
  })

  await assert.rejects(
    service.update({
      projectId: 'node-service-project',
      expectedRevision: 3,
      nodeId: taskOne.selectedNodeId,
      title: '任务一',
      actionStatus: 'BLOCKED',
      replaceCurrentNode: false
    }),
    /阻塞原因不能为空/
  )

  const firstCurrent = await service.setCurrent({
    projectId: 'node-service-project',
    expectedRevision: 3,
    nodeId: taskOne.selectedNodeId,
    replaceCurrentNode: false
  })
  assert.equal(firstCurrent.aggregate.currentNode?.id, taskOne.selectedNodeId)

  await assert.rejects(
    service.setCurrent({
      projectId: 'node-service-project',
      expectedRevision: 4,
      nodeId: taskTwo.selectedNodeId,
      replaceCurrentNode: false
    }),
    /项目已有 当前节点/
  )

  const switched = await service.setCurrent({
    projectId: 'node-service-project',
    expectedRevision: 4,
    nodeId: taskTwo.selectedNodeId,
    replaceCurrentNode: true
  })
  const actionNodes = switched.aggregate.nodes.filter(
    (node) => node.type === 'TASK' || node.type === 'DECISION'
  )

  assert.equal(switched.aggregate.currentNode?.id, taskTwo.selectedNodeId)
  assert.equal(actionNodes.filter((node) => node.actionStatus === 'IN_PROGRESS').length, 1)
  assert.equal(
    actionNodes.find((node) => node.id === taskOne.selectedNodeId)?.actionStatus,
    'NOT_STARTED'
  )

  const completed = await service.update({
    projectId: 'node-service-project',
    expectedRevision: switched.aggregate.project.revision,
    nodeId: taskOne.selectedNodeId,
    title: '任务一',
    actionStatus: 'COMPLETED',
    replaceCurrentNode: false
  })
  const reopenedAsCurrent = await service.update({
    projectId: 'node-service-project',
    expectedRevision: completed.aggregate.project.revision,
    nodeId: taskOne.selectedNodeId,
    title: '任务一',
    actionStatus: 'IN_PROGRESS',
    replaceCurrentNode: true
  })
  const reopenedActions = reopenedAsCurrent.aggregate.nodes.filter(
    (node) => node.type === 'TASK' || node.type === 'DECISION'
  )
  assert.equal(reopenedAsCurrent.aggregate.project.revision, completed.aggregate.project.revision + 1)
  assert.equal(reopenedAsCurrent.aggregate.currentNode?.id, taskOne.selectedNodeId)
  assert.equal(reopenedActions.filter((node) => node.actionStatus === 'IN_PROGRESS').length, 1)
  assert.equal(reopenedActions.find((node) => node.id === taskTwo.selectedNodeId)?.actionStatus, 'NOT_STARTED')
})

test('updates Node Detail atomically without changing tree execution semantics', async () => {
  const repository = new InMemoryProjectRepository()
  const service = new NodeService(repository)
  await repository.save(createProject())

  const phase = await service.create({
    projectId: 'node-service-project',
    expectedRevision: 0,
    parentId: null,
    type: 'PHASE',
    title: '详情阶段'
  })
  const task = await service.create({
    projectId: 'node-service-project',
    expectedRevision: 1,
    parentId: phase.selectedNodeId,
    type: 'TASK',
    title: '详情任务'
  })

  const firstUpdate = await service.update({
    projectId: 'node-service-project',
    expectedRevision: 2,
    nodeId: task.selectedNodeId,
    title: '详情任务 V2',
    description: '  明确节点目标  ',
    checklistItems: [
      { id: null, title: '  编写规格  ', isCompleted: true },
      { id: null, title: '完成验收', isCompleted: false }
    ],
    outputs: [{ id: null, title: '  实现文档  ' }],
    definitionOfDone: '  所有检查通过  ',
    notes: '  保持纯文本  ',
    actionStatus: 'NOT_STARTED',
    replaceCurrentNode: false
  })
  const savedTask = firstUpdate.aggregate.nodes.find((node) => node.id === task.selectedNodeId)

  assert.equal(savedTask?.description, '明确节点目标')
  assert.equal(savedTask?.checklistItems.length, 2)
  assert.equal(savedTask?.checklistItems[0]?.title, '编写规格')
  assert.equal(savedTask?.checklistItems[0]?.isCompleted, true)
  assert.ok(savedTask?.checklistItems[0]?.id)
  assert.equal(savedTask?.outputs[0]?.title, '实现文档')
  assert.equal(savedTask?.definitionOfDone, '所有检查通过')
  assert.equal(savedTask?.notes, '保持纯文本')
  assert.equal(firstUpdate.aggregate.progressPercent, 0)
  assert.equal(firstUpdate.aggregate.currentNode, null)

  const firstChecklistItem = savedTask?.checklistItems[0]
  assert.ok(firstChecklistItem)
  const secondUpdate = await service.update({
    projectId: 'node-service-project',
    expectedRevision: 3,
    nodeId: task.selectedNodeId,
    title: '详情任务 V2',
    checklistItems: [
      {
        id: firstChecklistItem.id,
        title: firstChecklistItem.title,
        isCompleted: false
      }
    ],
    replaceCurrentNode: false
  })
  const updatedTask = secondUpdate.aggregate.nodes.find((node) => node.id === task.selectedNodeId)

  assert.equal(updatedTask?.checklistItems.length, 1)
  assert.equal(updatedTask?.checklistItems[0]?.isCompleted, false)
  assert.equal(updatedTask?.checklistItems[0]?.createdAt, firstChecklistItem.createdAt)
  assert.equal(secondUpdate.aggregate.project.revision, 4)
  assert.equal(secondUpdate.aggregate.progressPercent, 0)

  const repositorySnapshot = await repository.listNodes('node-service-project')
  repositorySnapshot[1]?.checklistItems.push({
    id: 'external-mutation',
    title: '不应写回',
    isCompleted: false,
    createdAt: timestamp,
    updatedAt: timestamp
  })
  assert.equal((await repository.listNodes('node-service-project'))[1]?.checklistItems.length, 1)

  await assert.rejects(
    service.update({
      projectId: 'node-service-project',
      expectedRevision: 4,
      nodeId: task.selectedNodeId,
      title: '详情任务 V2',
      checklistItems: [{ id: null, title: '   ', isCompleted: false }],
      replaceCurrentNode: false
    }),
    /任务清单项不能为空/
  )
})

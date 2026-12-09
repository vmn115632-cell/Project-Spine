import assert from 'node:assert/strict'
import test from 'node:test'

import { ProjectService } from '../electron/application/projectService'
import { InMemoryProjectRepository } from '../electron/storage/inMemoryProjectRepository'
import type { Node } from '../src/models/node'
import type { Project } from '../src/models/project'

test('updates only project basics, increments revision and preserves the complete node aggregate', async () => {
  const repository = new InMemoryProjectRepository()
  const now = 100
  const project: Project = {
    id: 'editable-project', name: '原项目', goal: '原描述', status: 'ACTIVE', isStarred: true,
    revision: 3, archivedFromStatus: null, createdAt: now, updatedAt: now,
    lastCompletedAt: null, lastArchivedAt: null
  }
  const nodes: Node[] = [{
    id: 'current-task', projectId: project.id, parentId: 'module', type: 'TASK', title: '当前任务',
    description: null, checklistItems: [], outputs: [], definitionOfDone: null, notes: null,
    sortOrder: 0, actionStatus: 'IN_PROGRESS', blockedReason: null, startedAt: now,
    completedAt: null, decisionResult: null, decisionResultUpdatedAt: null,
    createdAt: now, updatedAt: now
  }, {
    id: 'phase', projectId: project.id, parentId: null, type: 'PHASE', title: '阶段',
    description: null, checklistItems: [], outputs: [], definitionOfDone: null, notes: null,
    sortOrder: 0, actionStatus: null, createdAt: now, updatedAt: now
  }, {
    id: 'module', projectId: project.id, parentId: 'phase', type: 'MODULE', title: '模块',
    description: null, checklistItems: [], outputs: [], definitionOfDone: null, notes: null,
    sortOrder: 0, actionStatus: null, createdAt: now, updatedAt: now
  }]
  await repository.saveAggregate(project, [nodes[1]!, nodes[2]!, nodes[0]!])
  const beforeNodes = await repository.listNodes(project.id)

  const result = await new ProjectService(repository).update({
    projectId: project.id,
    expectedRevision: project.revision,
    name: '  更新后的项目  ',
    goal: '  更新后的描述  '
  })

  assert.equal(result.summary.id, project.id)
  assert.equal(result.summary.name, '更新后的项目')
  assert.equal(result.summary.goal, '更新后的描述')
  assert.equal(result.summary.revision, project.revision + 1)
  assert.equal(result.aggregate.currentNode?.id, 'current-task')
  assert.deepEqual(await repository.listNodes(project.id), beforeNodes)
  assert.equal((await repository.findById(project.id))?.isStarred, true)
})

test('rejects empty, oversized and stale project updates without mutation', async () => {
  const repository = new InMemoryProjectRepository()
  const service = new ProjectService(repository)
  const created = await service.create({ name: '保持不变', goal: '原描述' })

  await assert.rejects(() => service.update({
    projectId: created.id, expectedRevision: created.revision, name: '   ', goal: ''
  }), /项目名称不能为空/)
  await assert.rejects(() => service.update({
    projectId: created.id, expectedRevision: created.revision, name: 'x'.repeat(81), goal: ''
  }), /不能超过 80/)
  await assert.rejects(() => service.update({
    projectId: created.id, expectedRevision: created.revision + 1, name: '新名称', goal: ''
  }), /其他操作中更新/)
  assert.equal((await repository.findById(created.id))?.name, '保持不变')
})

test('creates a protection backup before deleting the complete project aggregate', async () => {
  const repository = new InMemoryProjectRepository()
  const calls: string[] = []
  const service = new ProjectService(repository, async () => { calls.push('backup') })
  const created = await service.create({ name: '待删除项目', goal: '' })
  const result = await service.delete({ projectId: created.id, expectedName: created.name, confirmed: true })
  calls.push('deleted')
  assert.deepEqual(calls, ['backup', 'deleted'])
  assert.equal(result.deletedProjectId, created.id)
  assert.equal(await repository.findById(created.id), null)
  assert.equal((await repository.listNodes(created.id)).length, 0)
})

test('backup failure and missing confirmation preserve the project', async () => {
  const repository = new InMemoryProjectRepository()
  const service = new ProjectService(repository, async () => { throw new Error('backup failed') })
  const created = await service.create({ name: '保留项目', goal: '' })
  await assert.rejects(
    service.delete({ projectId: created.id, expectedName: created.name, confirmed: false }),
    /明确确认/
  )
  await assert.rejects(
    service.delete({ projectId: created.id, expectedName: created.name, confirmed: true }),
    /backup failed/
  )
  assert.ok(await repository.findById(created.id))
})

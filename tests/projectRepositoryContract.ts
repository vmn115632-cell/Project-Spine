import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { largeWorkshopBlueprint, rehearsalTask } from './fixtures/workshopBlueprint'

import { FrameworkBuilderService } from '../electron/application/frameworkBuilderService'
import { MiniQuickActionService } from '../electron/application/miniQuickActionService'
import { NodeService } from '../electron/application/nodeService'
import { ProjectService } from '../electron/application/projectService'
import { InMemoryProjectRepository } from '../electron/storage/inMemoryProjectRepository'
import type { ProjectRepository } from '../electron/storage/projectRepository'
import { SqliteStorage } from '../electron/storage/sqlite/sqliteStorage'
import { resolveStoragePaths } from '../electron/storage/sqlite/storagePaths'
import { SQLiteProjectRepository } from '../electron/storage/sqliteProjectRepository'
import { parseProjectBlueprintJson } from '../src/models/blueprint'
import type { Node } from '../src/models/node'
import type { Project } from '../src/models/project'

const baseProject: Project = {
  id: 'repository-project',
  name: 'Repository Contract',
  goal: '验证领域数据完整持久化',
  status: 'ACTIVE',
  isStarred: true,
  revision: 0,
  archivedFromStatus: null,
  createdAt: 1,
  updatedAt: 1,
  lastCompletedAt: null,
  lastArchivedAt: null
}

const baseNodes: Node[] = [
  {
    id: 'phase', projectId: baseProject.id, parentId: null, type: 'PHASE', title: '阶段',
    description: '阶段目标', checklistItems: [], outputs: [], definitionOfDone: '阶段完成标准',
    notes: '阶段备注', sortOrder: 0, actionStatus: null, createdAt: 2, updatedAt: 2
  },
  {
    id: 'module', projectId: baseProject.id, parentId: 'phase', type: 'MODULE', title: '模块',
    description: '模块目标', checklistItems: [], outputs: [], definitionOfDone: null,
    notes: null, sortOrder: 0, actionStatus: null, createdAt: 3, updatedAt: 3
  },
  {
    id: 'task', projectId: baseProject.id, parentId: 'module', type: 'TASK', title: '执行任务',
    description: '任务目标', checklistItems: [{
      id: 'check-1', title: '完成验证', isCompleted: false, createdAt: 4, updatedAt: 4
    }], outputs: [{ id: 'output-1', title: '验证记录', createdAt: 4, updatedAt: 4 }],
    definitionOfDone: '所有断言通过', notes: '原始记录', sortOrder: 0,
    actionStatus: 'IN_PROGRESS', blockedReason: null, startedAt: 4, completedAt: null,
    decisionResult: null, decisionResultUpdatedAt: null, createdAt: 4, updatedAt: 4
  },
  {
    id: 'decision', projectId: baseProject.id, parentId: 'module', type: 'DECISION', title: '架构决策',
    description: '选择存储方式', checklistItems: [], outputs: [{
      id: 'output-2', title: '决策记录', createdAt: 5, updatedAt: 5
    }], definitionOfDone: '记录决策结果', notes: 'SQLite 优先', sortOrder: 1,
    actionStatus: 'COMPLETED', blockedReason: null, startedAt: 5, completedAt: 6,
    decisionResult: '采用 SQLite', decisionResultUpdatedAt: 6, createdAt: 5, updatedAt: 6
  }
]

export async function runRepositoryPersistenceTests(testRoot: string): Promise<void> {
  await verifyRepositoryContract('Memory', new InMemoryProjectRepository())

  const contractStorage = new SqliteStorage(resolveStoragePaths(resolve(testRoot, 'contract')))
  await contractStorage.initialize()
  try {
    await verifyRepositoryContract('SQLite', new SQLiteProjectRepository(contractStorage))
  } finally {
    contractStorage.close()
  }

  await verifySQLiteRestartAndRollback(resolve(testRoot, 'restart'))
  await verifyWorkshopBlueprintAndQuickActions(resolve(testRoot, 'blueprint'))
}

async function verifyRepositoryContract(label: string, repository: ProjectRepository): Promise<void> {
  await repository.save(baseProject)
  assert.deepEqual(await repository.findById(baseProject.id), baseProject, `${label}: save/find project`)
  assert.deepEqual(await repository.list(), [baseProject], `${label}: list projects`)

  await repository.saveAggregate(baseProject, baseNodes)
  assert.deepEqual(await repository.listNodes(baseProject.id), baseNodes, `${label}: nested hierarchy and fields`)
  assert.deepEqual(await repository.listAllNodes(), baseNodes, `${label}: list all nodes`)

  const detached = await repository.listNodes(baseProject.id)
  const detachedTask = detached.find((node) => node.id === 'task')
  if (!detachedTask) throw new Error(`${label}: missing detached task`)
  detachedTask.checklistItems[0]!.title = 'mutated outside repository'
  assert.equal(
    (await repository.listNodes(baseProject.id)).find((node) => node.id === 'task')?.checklistItems[0]?.title,
    '完成验证',
    `${label}: reads are detached`
  )

  const updatedProject: Project = { ...baseProject, revision: 1, updatedAt: 10 }
  const updatedTask: Node = {
    ...baseNodes[2]!,
    sortOrder: 1,
    actionStatus: 'BLOCKED',
    blockedReason: '等待外部输入',
    notes: '原始记录\n快速记录',
    checklistItems: [{
      ...baseNodes[2]!.checklistItems[0]!, isCompleted: true, updatedAt: 10
    }],
    updatedAt: 10
  } as Node
  const updatedDecision: Node = {
    ...baseNodes[3]!,
    sortOrder: 0,
    actionStatus: 'IN_PROGRESS',
    blockedReason: null,
    completedAt: null,
    startedAt: 10,
    updatedAt: 10
  } as Node
  const updatedNodes = [baseNodes[0]!, baseNodes[1]!, updatedDecision, updatedTask]
  await repository.saveAggregate(updatedProject, updatedNodes)

  assert.deepEqual(await repository.findById(baseProject.id), updatedProject, `${label}: revision`)
  assert.deepEqual(await repository.listNodes(baseProject.id), updatedNodes, `${label}: order and update`)

  const afterDeleteProject = { ...updatedProject, revision: 2, updatedAt: 11 }
  const remainingTask = { ...updatedTask, sortOrder: 0, updatedAt: 11 } as Node
  const afterDeleteNodes = [baseNodes[0]!, baseNodes[1]!, remainingTask]
  await repository.saveAggregate(afterDeleteProject, afterDeleteNodes)
  assert.deepEqual(await repository.listNodes(baseProject.id), afterDeleteNodes, `${label}: delete by aggregate`)

  await assert.rejects(
    () => repository.saveAggregate(afterDeleteProject, [
      { ...remainingTask, projectId: 'another-project' } as Node
    ]),
    /其他项目节点/
  )

  const archivedProject: Project = {
    ...afterDeleteProject,
    status: 'ARCHIVED',
    archivedFromStatus: 'ACTIVE',
    revision: 3,
    updatedAt: 12,
    lastArchivedAt: 12
  }
  await repository.save(archivedProject)
  assert.deepEqual(await repository.findById(baseProject.id), archivedProject, `${label}: lifecycle fields`)
  assert.deepEqual(await repository.listNodes(baseProject.id), afterDeleteNodes, `${label}: project save keeps nodes`)
}

async function verifySQLiteRestartAndRollback(userDataDirectory: string): Promise<void> {
  const paths = resolveStoragePaths(userDataDirectory)
  let storage = new SqliteStorage(paths)
  await storage.initialize()
  let repository = new SQLiteProjectRepository(storage)
  await repository.saveAggregate(baseProject, baseNodes)
  storage.close()

  storage = new SqliteStorage(paths)
  await storage.initialize()
  repository = new SQLiteProjectRepository(storage)
  assert.deepEqual(await repository.findById(baseProject.id), baseProject, 'restart preserves Project')
  assert.deepEqual(await repository.listNodes(baseProject.id), baseNodes, 'restart preserves complete tree')

  const invalidProject = { ...baseProject, revision: 1, updatedAt: 20 }
  const invalidNodes: Node[] = [
    baseNodes[0]!,
    baseNodes[1]!,
    { ...baseNodes[2]!, actionStatus: 'BLOCKED', blockedReason: null, updatedAt: 20 } as Node,
    baseNodes[3]!
  ]
  await assert.rejects(() => repository.saveAggregate(invalidProject, invalidNodes))
  assert.deepEqual(await repository.findById(baseProject.id), baseProject, 'rollback preserves revision')
  assert.deepEqual(await repository.listNodes(baseProject.id), baseNodes, 'rollback preserves aggregate')

  const updatedBasics = await new ProjectService(repository).update({
    projectId: baseProject.id,
    expectedRevision: baseProject.revision,
    name: '  Repository Contract Updated  ',
    goal: '  重启后仍保留项目描述  '
  })
  assert.equal(updatedBasics.aggregate.currentNode?.id, 'task')
  assert.deepEqual(await repository.listNodes(baseProject.id), baseNodes, 'project update preserves nodes')
  storage.close()

  storage = new SqliteStorage(paths)
  await storage.initialize()
  repository = new SQLiteProjectRepository(storage)
  const persistedProject = await repository.findById(baseProject.id)
  assert.equal(persistedProject?.name, 'Repository Contract Updated')
  assert.equal(persistedProject?.goal, '重启后仍保留项目描述')
  assert.equal(persistedProject?.revision, baseProject.revision + 1)
  assert.deepEqual(await repository.listNodes(baseProject.id), baseNodes, 'restart preserves nodes after project update')
  storage.close()
}

async function verifyWorkshopBlueprintAndQuickActions(userDataDirectory: string): Promise<void> {
  const validation = parseProjectBlueprintJson(JSON.stringify(largeWorkshopBlueprint))
  assert.equal(validation.errors.length, 0)
  assert.ok(validation.blueprint)

  const paths = resolveStoragePaths(userDataDirectory)
  let storage = new SqliteStorage(paths)
  await storage.initialize()
  let repository = new SQLiteProjectRepository(storage)
  const imported = await new ProjectService(repository).importBlueprint({ blueprint: validation.blueprint! })
  const beforeRestart = await new FrameworkBuilderService(repository).getProjectAggregate(imported.id)
  assert.equal(beforeRestart.nodes.length, 97)
  assert.equal(beforeRestart.nodes.filter((node) => node.type === 'PHASE').length, 9)
  assert.equal(beforeRestart.currentNode?.name, rehearsalTask)
  const originalFingerprint = aggregateFingerprint(beforeRestart.nodes)
  storage.close()

  storage = new SqliteStorage(paths)
  await storage.initialize()
  repository = new SQLiteProjectRepository(storage)
  let frameworkService = new FrameworkBuilderService(repository)
  const restored = await frameworkService.getProjectAggregate(imported.id)
  assert.equal(restored.project.revision, beforeRestart.project.revision)
  assert.equal(aggregateFingerprint(restored.nodes), originalFingerprint)
  assert.deepEqual(restored.currentNode, beforeRestart.currentNode)

  const current = restored.nodes.find((node) => node.id === restored.currentNode?.id)
  if (!current || (current.type !== 'TASK' && current.type !== 'DECISION')) {
    throw new Error('Synthetic Blueprint Current Node 无效。')
  }
  const checklist = current.checklistItems[0]
  if (!checklist) throw new Error('Synthetic Blueprint Current Node 缺少 Checklist。')

  let revision = restored.project.revision
  const nodeService = new NodeService(repository)
  const quickActions = new MiniQuickActionService(frameworkService, nodeService)
  let result = await quickActions.execute(imported.id, {
    type: 'TOGGLE_CHECKLIST',
    nodeId: current.id,
    itemId: checklist.id,
    isCompleted: !checklist.isCompleted,
    expectedRevision: revision
  })
  revision = result.aggregate.project.revision
  result = await quickActions.execute(imported.id, {
    type: 'APPEND_NOTE',
    nodeId: current.id,
    note: 'Workshop restart check',
    expectedRevision: revision
  })
  revision = result.aggregate.project.revision
  result = await quickActions.execute(imported.id, {
    type: 'SET_STATUS',
    nodeId: current.id,
    status: 'BLOCKED',
    blockedReason: 'Waiting for a volunteer',
    expectedRevision: revision
  })
  revision = result.aggregate.project.revision
  storage.close()

  storage = new SqliteStorage(paths)
  await storage.initialize()
  repository = new SQLiteProjectRepository(storage)
  frameworkService = new FrameworkBuilderService(repository)
  const modified = await frameworkService.getProjectAggregate(imported.id)
  const modifiedCurrent = modified.nodes.find((node) => node.id === current.id)
  assert.equal(modified.project.revision, revision)
  assert.equal(modifiedCurrent?.checklistItems[0]?.isCompleted, !checklist.isCompleted)
  assert.match(modifiedCurrent?.notes ?? '', /Workshop restart check/)
  assert.equal(
    modifiedCurrent && (modifiedCurrent.type === 'TASK' || modifiedCurrent.type === 'DECISION')
      ? modifiedCurrent.actionStatus
      : null,
    'BLOCKED'
  )
  assert.equal(
    modifiedCurrent && (modifiedCurrent.type === 'TASK' || modifiedCurrent.type === 'DECISION')
      ? modifiedCurrent.blockedReason
      : null,
    'Waiting for a volunteer'
  )
  storage.close()
}

function aggregateFingerprint(nodes: readonly Node[]): string {
  return JSON.stringify(nodes.map((node) => ({
    id: node.id,
    projectId: node.projectId,
    parentId: node.parentId,
    type: node.type,
    title: node.title,
    description: node.description,
    checklistItems: node.checklistItems,
    outputs: node.outputs,
    definitionOfDone: node.definitionOfDone,
    notes: node.notes,
    sortOrder: node.sortOrder,
    actionStatus: node.actionStatus,
    blockedReason: node.type === 'TASK' || node.type === 'DECISION' ? node.blockedReason : null,
    decisionResult: node.type === 'DECISION' ? node.decisionResult : null,
    startedAt: node.type === 'TASK' || node.type === 'DECISION' ? node.startedAt : null,
    completedAt: node.type === 'TASK' || node.type === 'DECISION' ? node.completedAt : null,
    decisionResultUpdatedAt: node.type === 'DECISION' ? node.decisionResultUpdatedAt : null,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt
  })))
}

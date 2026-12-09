import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { ProjectService } from '../electron/application/projectService'
import { DataRootLocator } from '../electron/storage/dataRootLocator'
import { DataRootMigrationService } from '../electron/storage/dataRootMigrationService'
import { resolveStoragePaths } from '../electron/storage/sqlite/storagePaths'
import { StorageRecoveryManager } from '../electron/storage/sqlite/storageRecoveryManager'
import { SqliteUiStateRepository } from '../electron/storage/sqliteUiStateRepository'
import type { ProjectSpineBlueprintV01 } from '../src/models/blueprint'
import { createDefaultWorkspaceUiState } from '../src/models/uiState'

export async function verifyDataRootMigration(testRoot: string): Promise<void> {
  const configRoot = join(testRoot, 'config')
  const sourceRoot = join(testRoot, 'source-data')
  const targetRoot = join(testRoot, '中文 数据目录')
  mkdirSync(configRoot, { recursive: true })
  const sourceManager = new StorageRecoveryManager(resolveStoragePaths(sourceRoot))
  const sourceRuntime = await sourceManager.initialize()
  assert.ok(sourceRuntime)
  const projects = new ProjectService(sourceRuntime.repository)
  const blueprint: ProjectSpineBlueprintV01 = {
    schemaVersion: '0.1',
    project: { name: '迁移保真项目', description: '保留中文与工作现场' },
    nodes: [{
      id: 'phase', title: '迁移阶段', type: 'phase', goal: '验证完整聚合', children: [{
        id: 'module', title: '迁移模块', type: 'module', children: [
          {
            id: 'task', title: '当前任务', type: 'task', status: 'doing',
            tasks: [{ title: '已核对清单', isCompleted: true }],
            outputs: ['迁移产物'], notes: '迁移备注', definitionOfDone: '重启后仍完整', children: []
          },
          {
            id: 'decision', title: '已完成决策', type: 'decision', status: 'done',
            decisionResult: '继续使用兼容 Schema', children: []
          }
        ]
      }]
    }]
  }
  const created = await projects.importBlueprint({ blueprint })
  const sourceProject = await sourceRuntime.repository.findById(created.id)
  const sourceNodes = await sourceRuntime.repository.listNodes(created.id)
  assert.ok(sourceProject)
  assert.equal(sourceNodes.length, 4)
  const currentNode = sourceNodes.find((node) => node.title === '当前任务')!
  const containerIds = sourceNodes.filter((node) => node.type === 'PHASE' || node.type === 'MODULE').map((node) => node.id)
  const sourceUiRepository = new SqliteUiStateRepository(sourceRuntime.storage)
  const workspace = createDefaultWorkspaceUiState()
  workspace.lastSurface = 'MINI'
  workspace.lastOpenedProjectId = created.id
  workspace.miniWindow.sizePreset = 'WIDE'
  workspace.mainByProject[created.id] = {
    projectRevision: sourceProject.revision,
    selectedNodeId: currentNode.id,
    expandedNodeIds: containerIds,
    viewMode: 'TREE',
    detailCollapsed: false,
    splitRatio: 62
  }
  workspace.miniByProject[created.id] = {
    projectRevision: sourceProject.revision,
    currentNodeId: currentNode.id,
    structureKey: sourceNodes.map((node) => node.id).join(':'),
    selectedNodeId: currentNode.id,
    expandedNodeIds: containerIds,
    scrollTop: 240
  }
  await sourceUiRepository.save(workspace)
  await sourceRuntime.storage.createProtectiveBackup()
  assert.ok(readdirSync(resolveStoragePaths(sourceRoot).backupDirectory).length > 0)
  await new Promise((resolveWait) => setTimeout(resolveWait, 1_100))
  const locator = new DataRootLocator(configRoot, join(testRoot, 'install'), join(testRoot, 'source-code'))
  const migration = new DataRootMigrationService(locator, sourceRoot, sourceRuntime.storage, async () => undefined)

  await migration.migrate(targetRoot)
  sourceManager.close()
  assert.equal(locator.resolveActiveRoot().toLocaleLowerCase(), realpathSync.native(targetRoot).toLocaleLowerCase())
  assert.equal(existsSync(resolveStoragePaths(sourceRoot).databaseFile), true, 'source data is preserved')
  assert.equal(existsSync(resolveStoragePaths(targetRoot).databaseFile), true, 'target database exists')
  assert.ok(readdirSync(resolveStoragePaths(targetRoot).backupDirectory).length >= 2, 'existing and migration backups are migrated')
  const targetManager = new StorageRecoveryManager(resolveStoragePaths(targetRoot))
  const targetRuntime = await targetManager.initialize()
  assert.ok(targetRuntime)
  assert.deepEqual(await targetRuntime.repository.findById(created.id), sourceProject)
  assert.deepEqual(await targetRuntime.repository.listNodes(created.id), sourceNodes)
  assert.deepEqual(await new SqliteUiStateRepository(targetRuntime.storage).load(), workspace)
  targetManager.close()
}

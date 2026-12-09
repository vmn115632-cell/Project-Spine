import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'

import Database from 'better-sqlite3'

import { SqliteBackupService, BACKUP_RETENTION_COUNT } from '../electron/storage/sqlite/backupService'
import { runMigrations } from '../electron/storage/sqlite/migration'
import { SQLITE_MIGRATIONS } from '../electron/storage/sqlite/migrations'
import { StorageRecoveryManager } from '../electron/storage/sqlite/storageRecoveryManager'
import { SqliteStorage } from '../electron/storage/sqlite/sqliteStorage'
import { prepareStorageDirectories, resolveStoragePaths } from '../electron/storage/sqlite/storagePaths'
import { StorageEventLogger } from '../electron/storage/sqlite/storageEventLogger'
import { SQLiteProjectRepository } from '../electron/storage/sqliteProjectRepository'
import type { Node } from '../src/models/node'
import type { Project } from '../src/models/project'

const project: Project = {
  id: 'recovery-project',
  name: 'Recovery Contract',
  goal: '验证安全恢复',
  status: 'ACTIVE',
  isStarred: false,
  revision: 7,
  archivedFromStatus: null,
  createdAt: 10,
  updatedAt: 20,
  lastCompletedAt: null,
  lastArchivedAt: null
}

const phase: Node = {
  id: 'recovery-phase',
  projectId: project.id,
  parentId: null,
  type: 'PHASE',
  title: '恢复阶段',
  description: '保留聚合',
  checklistItems: [],
  outputs: [],
  definitionOfDone: '恢复成功',
  notes: '重要备注',
  sortOrder: 0,
  actionStatus: null,
  createdAt: 10,
  updatedAt: 20
}

export async function verifyStorageRecovery(testRoot: string): Promise<void> {
  await verifyMigrationBackup(resolve(testRoot, 'migration'))
  await verifyBackupFailureStopsMigration(resolve(testRoot, 'migration-failure'))
  await verifyAutomaticBackupAndRetention(resolve(testRoot, 'automatic'))
  await verifyRecoveryAndQuarantine(resolve(testRoot, 'recovery'))
}

async function verifyMigrationBackup(userData: string): Promise<void> {
  const paths = resolveStoragePaths(userData)
  createVersionOneDatabase(paths.databaseFile, userData)
  const backups = new SqliteBackupService(paths, new StorageEventLogger(paths))
  const storage = new SqliteStorage(paths, backups)
  const health = await storage.initialize()
  assert.equal(health.schemaVersion, 3, 'migration advances schema version')
  assert.equal(
    backups.scanCandidates().filter((candidate) => candidate.type === 'PRE_MIGRATION').length,
    1,
    'pending migration creates a verified backup first'
  )
  storage.close()

  const reopened = new SqliteStorage(paths, backups)
  await reopened.initialize()
  assert.equal(
    backups.scanCandidates().filter((candidate) => candidate.type === 'PRE_MIGRATION').length,
    1,
    'no pending migration creates no meaningless backup'
  )
  reopened.close()
}

async function verifyBackupFailureStopsMigration(userData: string): Promise<void> {
  const paths = resolveStoragePaths(userData)
  createVersionOneDatabase(paths.databaseFile, userData)
  const storage = new SqliteStorage(paths, {
    create: async () => { throw new Error('controlled backup failure') },
    createAutomaticIfDue: async () => null
  })
  await assert.rejects(() => storage.initialize(), /controlled backup failure/)

  const database = new Database(paths.databaseFile, { readonly: true, fileMustExist: true })
  try {
    assert.equal(database.pragma('user_version', { simple: true }), 1, 'failed backup prevents migration')
    assert.deepEqual(
      database.prepare('SELECT version FROM schema_migrations ORDER BY version').pluck().all(),
      [1]
    )
  } finally {
    database.close()
  }
}

async function verifyAutomaticBackupAndRetention(userData: string): Promise<void> {
  const paths = resolveStoragePaths(userData)
  let now = Date.UTC(2026, 8, 17, 1, 0, 0)
  const backups = new SqliteBackupService(paths, new StorageEventLogger(paths), () => now)
  const storage = new SqliteStorage(paths, backups)
  await storage.initialize()
  const repository = new SQLiteProjectRepository(storage)
  await repository.saveAggregate(project, [phase])
  await storage.waitForBackgroundTasks()
  const first = backups.scanCandidates()[0]
  assert.ok(first, 'first successful domain write creates the first backup')

  const snapshot = new Database(join(paths.backupDirectory, first.id), { readonly: true, fileMustExist: true })
  try {
    assert.equal(snapshot.prepare('SELECT revision FROM projects WHERE id = ?').pluck().get(project.id), 7)
    assert.equal(snapshot.prepare('SELECT count(*) FROM nodes WHERE project_id = ?').pluck().get(project.id), 1)
  } finally {
    snapshot.close()
  }

  for (let index = 0; index < BACKUP_RETENTION_COUNT + 2; index += 1) {
    now += 60_000
    await backups.create(storage.read((database) => database), 'AUTOMATIC', 2)
  }
  now += 60_000
  const critical = await backups.create(storage.read((database) => database), 'PRE_MIGRATION', 2)
  assert.equal(backups.scanCandidates().length, BACKUP_RETENTION_COUNT, 'backup retention keeps five valid snapshots')
  assert.equal(existsSync(critical.filePath), true, 'new critical pre-migration backup is never rotated away')
  storage.close()

  writeFileSync(join(paths.backupDirectory, 'project-spine-automatic-20260917T030000Z-v2.db'), 'invalid')
  assert.equal(
    backups.scanCandidates().some((candidate) => candidate.id.includes('030000')),
    false,
    'invalid backup candidate is excluded'
  )
}

async function verifyRecoveryAndQuarantine(userData: string): Promise<void> {
  const paths = resolveStoragePaths(userData)
  createVersionOneDatabase(paths.databaseFile, userData, true)
  const backups = new SqliteBackupService(paths, new StorageEventLogger(paths))
  const source = new Database(paths.databaseFile)
  await backups.create(source, 'AUTOMATIC', 1)
  source.close()

  writeFileSync(paths.databaseFile, 'controlled corrupt database')
  const corruptBefore = readFileSync(paths.databaseFile)
  const manager = new StorageRecoveryManager(paths)
  assert.equal(await manager.initialize(), null, 'corrupt database does not start the repository')
  const state = manager.getState()
  assert.equal(state.status, 'RECOVERY_REQUIRED', 'corrupt database enters recovery flow')
  if (state.status !== 'RECOVERY_REQUIRED') throw new Error('Expected recovery state.')
  assert.equal(state.candidates.length > 0, true, 'valid recovery candidate is offered')
  await assert.rejects(() => manager.restore(state.candidates[0]!.id, false), /确认/)
  assert.deepEqual(readFileSync(paths.databaseFile), corruptBefore, 'unconfirmed restore cannot overwrite database')

  const runtime = await manager.restore(state.candidates[0]!.id, true)
  const restoredProject = await runtime.repository.findById(project.id)
  const restoredNodes = await runtime.repository.listNodes(project.id)
  assert.equal(restoredProject?.revision, project.revision)
  assert.equal(restoredNodes.length, 1)
  assert.equal(restoredNodes[0]?.notes, phase.notes)
  assert.equal(runtime.storage.read((database) => database.pragma('user_version', { simple: true })), 3)
  assert.equal(
    readdirSync(paths.recoveryDirectory).some((name) => /^corrupt-.*\.db$/.test(name)),
    true,
    'original corrupt database is quarantined'
  )
  assert.equal(existsSync(join(paths.recoveryDirectory, 'recovery-report.json')), true)
  manager.close()
}

function createVersionOneDatabase(databaseFile: string, userData: string, withAggregate = false): void {
  const paths = resolveStoragePaths(userData)
  prepareStorageDirectories(paths)
  mkdirSync(resolve(databaseFile, '..'), { recursive: true })
  const database = new Database(databaseFile)
  try {
    database.pragma('foreign_keys = ON')
    runMigrations(database, [SQLITE_MIGRATIONS[0]!])
    if (withAggregate) {
      database.prepare(`
        INSERT INTO projects (
          id, name, goal, status, is_starred, revision, archived_from_status,
          created_at, updated_at, last_completed_at, last_archived_at
        ) VALUES (?, ?, ?, 'ACTIVE', 0, ?, NULL, ?, ?, NULL, NULL)
      `).run(project.id, project.name, project.goal, project.revision, project.createdAt, project.updatedAt)
      database.prepare(`
        INSERT INTO nodes (
          id, project_id, parent_id, type, title, description, checklist_items_json,
          outputs_json, definition_of_done, notes, sort_order, action_status, created_at, updated_at
        ) VALUES (?, ?, NULL, 'PHASE', ?, ?, '[]', '[]', ?, ?, 0, NULL, ?, ?)
      `).run(
        phase.id, phase.projectId, phase.title, phase.description,
        phase.definitionOfDone, phase.notes, phase.createdAt, phase.updatedAt
      )
    }
  } finally {
    database.close()
  }
}

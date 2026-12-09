import { strict as assert } from 'node:assert'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import Database from 'better-sqlite3'

import { defineMigration, runMigrations } from '../electron/storage/sqlite/migration'
import { SqliteStorage } from '../electron/storage/sqlite/sqliteStorage'
import { resolveStoragePaths } from '../electron/storage/sqlite/storagePaths'
import { runRepositoryPersistenceTests } from './projectRepositoryContract'
import { verifyStorageRecovery } from './storageRecovery.electron'
import { SqliteUiStateRepository } from '../electron/storage/sqliteUiStateRepository'
import { createDefaultWorkspaceUiState } from '../src/models/uiState'
import { verifyDataRootMigration } from './dataRootMigration.electron'

async function verifyFoundation(): Promise<void> {
  const testRoot = mkdtempSync(join(tmpdir(), 'project-spine-sqlite-'))
  const paths = resolveStoragePaths(join(testRoot, 'user-data'))

  try {
    const storage = new SqliteStorage(paths)
    const firstHealth = await storage.initialize()
    assert.equal(existsSync(paths.databaseFile), true, 'first initialization creates the database')
    assert.equal(existsSync(paths.metadataFile), true, 'first initialization creates storage metadata')
    assert.deepEqual(firstHealth.appliedMigrations, [1, 2, 3])
    assert.equal(firstHealth.schemaVersion, 3)
    assert.equal(firstHealth.journalMode.toLowerCase(), 'wal')
    assert.equal(firstHealth.synchronous, 2)
    assert.equal(firstHealth.foreignKeys, true)
    assert.equal(firstHealth.busyTimeout, 5_000)

    const schemaObjects = storage.read((database) =>
      database
        .prepare(
          `SELECT name FROM sqlite_master
           WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%'
           ORDER BY name`
        )
        .pluck()
        .all() as string[]
    )
    for (const expected of [
      'projects',
      'nodes',
      'schema_migrations',
      'nodes_phase_sort_unique',
      'nodes_child_sort_unique',
      'nodes_one_current_per_project',
      'nodes_project_index',
      'nodes_children_index',
      'ui_state'
    ]) {
      assert.equal(schemaObjects.includes(expected), true, `${expected} exists`)
    }

    verifyDomainConstraints(storage)
    await verifyUiStateStorage(storage)

    storage.transaction((database) => {
      database.exec('CREATE TABLE storage_probe (value TEXT PRIMARY KEY) STRICT;')
      database.prepare('INSERT INTO storage_probe (value) VALUES (?)').run('preserved')
    })

    assert.deepEqual(await storage.initialize(), firstHealth, 'initialize is idempotent while open')
    storage.close()

    const reopenedStorage = new SqliteStorage(paths)
    const reopenedHealth = await reopenedStorage.initialize()
    assert.deepEqual(reopenedHealth.appliedMigrations, [1, 2, 3], 'migration is not re-applied')
    assert.equal(
      reopenedStorage.read(
        (database) => database.prepare('SELECT count(*) FROM storage_probe').pluck().get() as number
      ),
      1,
      'repeat initialization preserves existing data'
    )

    reopenedStorage.transaction((database) => {
      database.prepare('INSERT INTO storage_probe (value) VALUES (?)').run('committed')
    })
    assert.equal(readProbeCount(reopenedStorage), 2, 'successful transaction commits')

    assert.throws(
      () =>
        reopenedStorage.transaction((database) => {
          database.prepare('INSERT INTO storage_probe (value) VALUES (?)').run('rolled-back')
          throw new Error('expected rollback')
        }),
      /expected rollback/
    )
    assert.equal(readProbeCount(reopenedStorage), 2, 'failed transaction rolls back')

    reopenedStorage.close()
    reopenedStorage.close()
    assert.equal(reopenedStorage.isOpen(), false, 'close is idempotent')
    assert.throws(() => reopenedStorage.read(() => undefined), /not open/)

    verifyPendingMigrationAndChecksum()
    verifyMigrationRollback()
    verifyRendererBoundary()
    await runRepositoryPersistenceTests(join(testRoot, 'repository-tests'))
    await verifyStorageRecovery(join(testRoot, 'recovery-tests'))
    await verifyDataRootMigration(join(testRoot, 'data-root-migration'))

    console.log('SQLite foundation and repository persistence tests passed.')
  } catch (error) {
    console.error('SQLite verification failed before cleanup.', error)
    throw error
  } finally {
    try {
      rmSync(testRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
    } catch (cleanupError) {
      console.error('SQLite test cleanup failed.', cleanupError)
    }
  }
}

async function verifyUiStateStorage(storage: SqliteStorage): Promise<void> {
  const repository = new SqliteUiStateRepository(storage)
  assert.deepEqual(await repository.load(), createDefaultWorkspaceUiState(), 'missing UI state uses defaults')

  const state = createDefaultWorkspaceUiState()
  state.lastSurface = 'MINI'
  state.lastOpenedProjectId = 'schema-project'
  state.miniWindow.sizePreset = 'WIDE'
  await repository.save(state)
  assert.deepEqual(await repository.load(), state, 'UI state persists independently')

  storage.transaction((database) => {
    database.prepare("UPDATE ui_state SET ui_version = 999, payload_json = '{\"version\":999}' WHERE key = 'workspace'").run()
  })
  assert.deepEqual(await repository.load(), createDefaultWorkspaceUiState(), 'incompatible UI state is discarded')
  assert.equal(storage.read((database) => database.prepare('SELECT count(*) FROM projects').pluck().get()), 1,
    'discarding UI state does not affect domain rows')
}

function readProbeCount(storage: SqliteStorage): number {
  return storage.read(
    (database) => database.prepare('SELECT count(*) FROM storage_probe').pluck().get() as number
  )
}

function verifyDomainConstraints(storage: SqliteStorage): void {
  storage.transaction((database) => {
    database
      .prepare(
        `INSERT INTO projects (
          id, name, goal, status, is_starred, revision, archived_from_status,
          created_at, updated_at, last_completed_at, last_archived_at
        ) VALUES (?, ?, NULL, 'ACTIVE', 0, 0, NULL, 1, 1, NULL, NULL)`
      )
      .run('schema-project', 'Schema project')

    database
      .prepare(
        `INSERT INTO nodes (
          id, project_id, parent_id, type, title, sort_order, action_status, created_at, updated_at
        ) VALUES (?, ?, NULL, 'PHASE', ?, 0, NULL, 1, 1)`
      )
      .run('schema-phase', 'schema-project', 'Schema phase')

    const insertAction = database.prepare(
      `INSERT INTO nodes (
        id, project_id, parent_id, type, title, sort_order, action_status,
        blocked_reason, decision_result, decision_result_updated_at, created_at, updated_at
      ) VALUES (?, 'schema-project', 'schema-phase', ?, ?, ?, ?, ?, ?, ?, 1, 1)`
    )

    assert.throws(
      () =>
        insertAction.run(
          'blocked-without-reason',
          'TASK',
          'Blocked without reason',
          0,
          'BLOCKED',
          null,
          null,
          null
        ),
      /invalid|constraint failed/i
    )
    assert.throws(
      () =>
        insertAction.run(
          'decision-without-result',
          'DECISION',
          'Decision without result',
          0,
          'COMPLETED',
          null,
          null,
          null
        ),
      /required|constraint failed/i
    )

    insertAction.run('current-one', 'TASK', 'Current one', 0, 'IN_PROGRESS', null, null, null)
    assert.throws(
      () =>
        insertAction.run('current-two', 'TASK', 'Current two', 1, 'IN_PROGRESS', null, null, null),
      /UNIQUE constraint failed/
    )
  })
}

function verifyPendingMigrationAndChecksum(): void {
  const database = new Database(':memory:')
  const first = defineMigration(1, 'first', 'CREATE TABLE first_table (id INTEGER PRIMARY KEY) STRICT;')
  const second = defineMigration(2, 'second', 'CREATE TABLE second_table (id INTEGER PRIMARY KEY) STRICT;')

  try {
    assert.deepEqual(runMigrations(database, [first]).appliedMigrations, [1])
    assert.deepEqual(runMigrations(database, [first, second]).appliedMigrations, [1, 2])
    assert.deepEqual(runMigrations(database, [first, second]).appliedMigrations, [1, 2])
    assert.equal(database.pragma('user_version', { simple: true }), 2)

    database.prepare('UPDATE schema_migrations SET checksum = ? WHERE version = 1').run('tampered')
    assert.throws(() => runMigrations(database, [first, second]), /does not match/)
  } finally {
    database.close()
  }
}

function verifyMigrationRollback(): void {
  const database = new Database(':memory:')
  const first = defineMigration(1, 'valid', 'CREATE TABLE rollback_probe (id INTEGER PRIMARY KEY) STRICT;')
  const invalid = defineMigration(2, 'invalid', 'CREATE TABLE invalid SQL;')

  try {
    assert.throws(() => runMigrations(database, [first, invalid]))
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .pluck()
      .all() as string[]
    assert.equal(tables.includes('rollback_probe'), false)
    assert.equal(tables.includes('schema_migrations'), false)
    assert.equal(database.pragma('user_version', { simple: true }), 0)
  } finally {
    database.close()
  }
}

function verifyRendererBoundary(): void {
  const projectRoot = process.cwd()
  const rendererFiles = collectSourceFiles(join(projectRoot, 'src'))
  const boundaryFiles = [
    join(projectRoot, 'electron/preload.ts'),
    join(projectRoot, 'electron/miniPreload.ts'),
    ...rendererFiles
  ]

  for (const filePath of boundaryFiles) {
    const source = readFileSync(filePath, 'utf8')
    assert.doesNotMatch(source, /better-sqlite3|executeSql|rawQuery|databasePath/)
  }
}

function collectSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(directory, entry.name)
    if (entry.isDirectory()) return collectSourceFiles(entryPath)
    return /\.tsx?$/.test(entry.name) ? [entryPath] : []
  })
}

void verifyFoundation().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})

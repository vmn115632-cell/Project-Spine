import { createHash } from 'node:crypto'

import type Database from 'better-sqlite3'

export interface Migration {
  version: number
  name: string
  sql: string
  checksum: string
}

interface AppliedMigration {
  version: number
  name: string
  checksum: string
}

export interface MigrationResult {
  schemaVersion: number
  appliedMigrations: number[]
}

export interface MigrationPlan {
  currentVersion: number
  pendingMigrations: readonly Migration[]
}

export function defineMigration(version: number, name: string, sql: string): Migration {
  return {
    version,
    name,
    sql,
    checksum: createHash('sha256').update(sql).digest('hex')
  }
}

export function runMigrations(
  database: Database.Database,
  migrations: readonly Migration[],
  appliedAt: () => number = Date.now
): MigrationResult {
  validateMigrationSequence(migrations)

  database.transaction(() => {
    database.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        checksum TEXT NOT NULL,
        applied_at INTEGER NOT NULL CHECK (applied_at >= 0)
      ) STRICT;
    `)

    const applied = database
      .prepare('SELECT version, name, checksum FROM schema_migrations ORDER BY version')
      .all() as AppliedMigration[]

    validateAppliedHistory(database, migrations, applied)

    const insertMigration = database.prepare(
      'INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)'
    )

    for (const migration of migrations.slice(applied.length)) {
      database.exec(migration.sql)
      insertMigration.run(migration.version, migration.name, migration.checksum, appliedAt())
      database.pragma(`user_version = ${migration.version}`)
    }
  })()

  const appliedMigrations = database
    .prepare('SELECT version FROM schema_migrations ORDER BY version')
    .pluck()
    .all() as number[]

  return {
    schemaVersion: readUserVersion(database),
    appliedMigrations
  }
}

export function inspectMigrationPlan(
  database: Database.Database,
  migrations: readonly Migration[]
): MigrationPlan {
  validateMigrationSequence(migrations)

  const ledgerExists = database
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
    .get() !== undefined
  const applied = ledgerExists
    ? database
        .prepare('SELECT version, name, checksum FROM schema_migrations ORDER BY version')
        .all() as AppliedMigration[]
    : []

  validateAppliedHistory(database, migrations, applied)
  return {
    currentVersion: readUserVersion(database),
    pendingMigrations: migrations.slice(applied.length)
  }
}

function validateMigrationSequence(migrations: readonly Migration[]): void {
  migrations.forEach((migration, index) => {
    const expectedVersion = index + 1
    if (migration.version !== expectedVersion) {
      throw new Error(`Migration sequence must contain version ${expectedVersion}.`)
    }
    if (migration.name.trim().length === 0 || migration.checksum.length !== 64) {
      throw new Error(`Migration ${migration.version} metadata is invalid.`)
    }
  })
}

function validateAppliedHistory(
  database: Database.Database,
  migrations: readonly Migration[],
  applied: readonly AppliedMigration[]
): void {
  applied.forEach((record, index) => {
    const expected = migrations[index]
    if (
      expected === undefined ||
      record.version !== expected.version ||
      record.name !== expected.name ||
      record.checksum !== expected.checksum
    ) {
      throw new Error(`Applied migration ${record.version} does not match the application history.`)
    }
  })

  const userVersion = readUserVersion(database)
  const ledgerVersion = applied.at(-1)?.version ?? 0
  if (userVersion !== ledgerVersion) {
    throw new Error('SQLite user_version does not match the migration ledger.')
  }
}

function readUserVersion(database: Database.Database): number {
  return database.pragma('user_version', { simple: true }) as number
}

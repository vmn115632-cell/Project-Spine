import type Database from 'better-sqlite3'

export type DatabaseHealthState = 'HEALTHY' | 'RECOVERABLE_PROBLEM' | 'FATAL_UNKNOWN'

export interface DatabaseHealthReport {
  state: DatabaseHealthState
  check: string
  schemaVersion: number
}

const REQUIRED_TABLES = ['nodes', 'projects', 'schema_migrations'] as const

export function inspectDatabaseHealth(database: Database.Database): DatabaseHealthReport {
  const rows = database.pragma('quick_check') as Array<Record<string, unknown>>
  const values = rows.flatMap((row) => Object.values(row)).map(String)
  if (values.length !== 1 || values[0]?.toLowerCase() !== 'ok') {
    return { state: 'RECOVERABLE_PROBLEM', check: 'QUICK_CHECK_FAILED', schemaVersion: readVersion(database) }
  }

  const tables = new Set(
    database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .pluck()
      .all() as string[]
  )
  const version = readVersion(database)
  if (version > 0 && REQUIRED_TABLES.some((table) => !tables.has(table))) {
    return { state: 'RECOVERABLE_PROBLEM', check: 'CRITICAL_SCHEMA_MISSING', schemaVersion: version }
  }

  return { state: 'HEALTHY', check: 'OK', schemaVersion: version }
}

export function assertHealthyDatabase(database: Database.Database): DatabaseHealthReport {
  const report = inspectDatabaseHealth(database)
  if (report.state !== 'HEALTHY') {
    throw new DatabaseHealthError(report)
  }
  return report
}

export class DatabaseHealthError extends Error {
  constructor(readonly report: DatabaseHealthReport) {
    super(`Database health check failed: ${report.check}.`)
    this.name = 'DatabaseHealthError'
  }
}

function readVersion(database: Database.Database): number {
  return database.pragma('user_version', { simple: true }) as number
}

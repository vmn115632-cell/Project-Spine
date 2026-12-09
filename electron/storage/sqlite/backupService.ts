import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync
} from 'node:fs'
import { basename, join } from 'node:path'

import Database from 'better-sqlite3'

import { inspectMigrationPlan } from './migration'
import { SQLITE_MIGRATIONS } from './migrations'
import { assertHealthyDatabase } from './databaseHealth'
import {
  readStorageMetadata,
  updateStorageMetadata,
  type StoragePaths
} from './storagePaths'
import type { StorageEventLogger } from './storageEventLogger'

export type BackupType = 'AUTOMATIC' | 'PRE_MIGRATION' | 'PROTECTIVE'

export interface BackupCandidate {
  id: string
  timestamp: number
  schemaVersion: number
  sizeBytes: number
  type: BackupType
  validation: 'VALID'
}

export interface BackupCreationResult {
  filePath: string
  candidate: BackupCandidate
}

export const BACKUP_RETENTION_COUNT = 5
export const AUTOMATIC_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1_000

export class SqliteBackupService {
  constructor(
    private readonly paths: StoragePaths,
    private readonly logger: StorageEventLogger,
    private readonly now: () => number = Date.now
  ) {}

  async create(
    database: Database.Database,
    type: BackupType,
    schemaVersion: number,
    context: { migrationId?: number } = {}
  ): Promise<BackupCreationResult> {
    mkdirSync(this.paths.backupDirectory, { recursive: true })
    const timestamp = this.now()
    const stamp = new Date(timestamp).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
    const typePart = type === 'AUTOMATIC' ? 'automatic' : type === 'PRE_MIGRATION' ? 'pre-migration' : 'protective'
    const fileName = `project-spine-${typePart}-${stamp}-v${schemaVersion}.db`
    const filePath = join(this.paths.backupDirectory, fileName)
    const temporaryPath = `${filePath}.partial`

    try {
      await database.backup(temporaryPath)
      const candidate = validateBackupFile(temporaryPath, fileName, type, timestamp)
      renameSync(temporaryPath, filePath)
      updateStorageMetadata(this.paths, schemaVersion, { successfulBackup: true })
      this.rotate(filePath)
      this.logger.write({ operation: 'BACKUP_CREATE', schemaVersion, migrationId: context.migrationId, result: 'SUCCESS' })
      return { filePath, candidate }
    } catch (error) {
      if (existsSync(temporaryPath)) unlinkSync(temporaryPath)
      this.logger.write({ operation: 'BACKUP_CREATE', schemaVersion, migrationId: context.migrationId, result: 'FAILED' })
      throw error
    }
  }

  async createAutomaticIfDue(database: Database.Database, schemaVersion: number): Promise<BackupCreationResult | null> {
    const candidates = this.scanCandidates()
    const latest = candidates.find((candidate) => candidate.type === 'AUTOMATIC')
    const metadata = readStorageMetadata(this.paths)
    const hasChanges =
      metadata !== null &&
      metadata.lastSuccessfulWriteAt !== null &&
      (candidates.length === 0 ||
        metadata.lastSuccessfulBackupAt === null ||
        metadata.lastSuccessfulWriteAt > metadata.lastSuccessfulBackupAt)
    const due = latest === undefined || this.now() - latest.timestamp >= AUTOMATIC_BACKUP_INTERVAL_MS

    if (!hasChanges || !due) return null
    return this.create(database, 'AUTOMATIC', schemaVersion)
  }

  scanCandidates(): BackupCandidate[] {
    if (!existsSync(this.paths.backupDirectory)) return []
    const candidates: BackupCandidate[] = []
    for (const entry of readdirSync(this.paths.backupDirectory, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      const parsed = parseBackupFileName(entry.name)
      if (parsed === null) continue
      try {
        candidates.push(validateBackupFile(
          join(this.paths.backupDirectory, entry.name),
          entry.name,
          parsed.type,
          parsed.timestamp
        ))
      } catch {
        this.logger.write({ operation: 'BACKUP_SCAN', result: 'INVALID_CANDIDATE' })
      }
    }
    return candidates.sort((left, right) => right.timestamp - left.timestamp)
  }

  resolveCandidate(candidateId: string): { candidate: BackupCandidate; filePath: string } | null {
    const candidate = this.scanCandidates().find((item) => item.id === candidateId)
    return candidate
      ? { candidate, filePath: join(this.paths.backupDirectory, candidate.id) }
      : null
  }

  private rotate(preservePath: string): void {
    const valid = this.scanCandidates()
    for (const candidate of valid.slice(BACKUP_RETENTION_COUNT)) {
      const filePath = join(this.paths.backupDirectory, candidate.id)
      if (filePath === preservePath) continue
      try {
        unlinkSync(filePath)
      } catch {
        this.logger.write({ operation: 'BACKUP_ROTATION', result: 'DELETE_FAILED' })
      }
    }
  }
}

function validateBackupFile(
  filePath: string,
  id: string,
  type: BackupType,
  timestamp: number
): BackupCandidate {
  const database = new Database(filePath, { readonly: true, fileMustExist: true })
  try {
    const health = assertHealthyDatabase(database)
    inspectMigrationPlan(database, SQLITE_MIGRATIONS)
    return {
      id: basename(id),
      timestamp,
      schemaVersion: health.schemaVersion,
      sizeBytes: statSync(filePath).size,
      type,
      validation: 'VALID'
    }
  } finally {
    database.close()
    removeSidecar(`${filePath}-wal`)
    removeSidecar(`${filePath}-shm`)
  }
}

function removeSidecar(filePath: string): void {
  if (existsSync(filePath)) unlinkSync(filePath)
}

function parseBackupFileName(fileName: string): { type: BackupType; timestamp: number } | null {
  const match = /^project-spine-(automatic|pre-migration|protective)-(\d{8}T\d{6}Z)-v\d+\.db$/.exec(fileName)
  if (!match) return null
  const raw = match[2]!
  const timestamp = Date.parse(
    `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(9, 11)}:${raw.slice(11, 13)}:${raw.slice(13, 15)}Z`
  )
  if (!Number.isFinite(timestamp)) return null
  return {
    type: match[1] === 'automatic' ? 'AUTOMATIC' : match[1] === 'protective' ? 'PROTECTIVE' : 'PRE_MIGRATION',
    timestamp
  }
}

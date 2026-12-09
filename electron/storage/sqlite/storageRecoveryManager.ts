import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { basename, join } from 'node:path'

import type { StorageProblemKind, StorageStartupState } from '../../../src/models/storageRecovery'
import type { ProjectRepository } from '../projectRepository'
import { SQLiteProjectRepository } from '../sqliteProjectRepository'
import { SqliteBackupService } from './backupService'
import { SqliteStorage } from './sqliteStorage'
import type { StoragePaths } from './storagePaths'
import { StorageEventLogger } from './storageEventLogger'

export interface ReadyStorageRuntime {
  storage: SqliteStorage
  repository: ProjectRepository
}

export class StorageRecoveryManager {
  private runtime: ReadyStorageRuntime | null = null
  private startupState: StorageStartupState = {
    status: 'RECOVERY_REQUIRED',
    health: 'FATAL_UNKNOWN',
    problem: 'UNKNOWN',
    message: '正在检查本地数据。',
    candidates: []
  }
  readonly logger: StorageEventLogger
  readonly backups: SqliteBackupService

  constructor(private readonly paths: StoragePaths) {
    this.logger = new StorageEventLogger(paths)
    this.backups = new SqliteBackupService(paths, this.logger)
  }

  async initialize(): Promise<ReadyStorageRuntime | null> {
    try {
      const runtime = await this.openAndValidate(this.paths)
      this.runtime = runtime
      this.startupState = { status: 'READY' }
      await runtime.storage.createAutomaticBackupIfDue().catch(() => undefined)
      this.logger.write({ operation: 'STARTUP_HEALTH', healthCheck: 'OK', result: 'HEALTHY' })
      return runtime
    } catch (error) {
      this.runtime?.storage.close()
      this.runtime = null
      const candidates = this.backups.scanCandidates()
      const problem = classifyStartupProblem(error, candidates.length)
      this.startupState = {
        status: 'RECOVERY_REQUIRED',
        health: candidates.length > 0 ? 'RECOVERABLE_PROBLEM' : 'FATAL_UNKNOWN',
        problem,
        message: userMessageFor(problem),
        candidates
      }
      this.logger.write({
        operation: 'STARTUP_HEALTH',
        healthCheck: problem,
        result: candidates.length > 0 ? 'RECOVERY_REQUIRED' : 'NO_VALID_BACKUP'
      })
      return null
    }
  }

  getState(): StorageStartupState {
    return this.startupState
  }

  getRuntime(): ReadyStorageRuntime | null {
    return this.runtime
  }

  async restore(candidateId: string, confirmed: boolean): Promise<ReadyStorageRuntime> {
    if (!confirmed) throw new Error('请先确认从所选备份恢复。')
    const resolved = this.backups.resolveCandidate(candidateId)
    if (!resolved) throw new Error('所选备份无效或已不可用。')

    this.runtime?.storage.close()
    this.runtime = null
    const temporaryDatabase = `${this.paths.databaseFile}.restore`
    const temporaryMetadata = `${this.paths.metadataFile}.restore`
    const temporaryPaths: StoragePaths = {
      ...this.paths,
      databaseFile: temporaryDatabase,
      metadataFile: temporaryMetadata
    }

    try {
      copyFileSync(resolved.filePath, temporaryDatabase)
      const checked = await this.openAndValidate(temporaryPaths)
      checked.storage.close()
      if (existsSync(temporaryMetadata)) unlinkSync(temporaryMetadata)

      const quarantineFile = this.quarantineCurrentDatabase()
      removeIfPresent(`${this.paths.databaseFile}-wal`)
      removeIfPresent(`${this.paths.databaseFile}-shm`)
      copyFileSync(temporaryDatabase, this.paths.databaseFile)
      removeIfPresent(temporaryDatabase)

      const runtime = await this.openAndValidate(this.paths)
      this.runtime = runtime
      this.startupState = { status: 'READY' }
      this.writeRecoveryReport(resolved.candidate.id, quarantineFile, 'SUCCESS')
      this.rotateQuarantine()
      this.logger.write({
        operation: 'RESTORE',
        schemaVersion: resolved.candidate.schemaVersion,
        selectedBackup: resolved.candidate.id,
        healthCheck: 'OK',
        result: 'SUCCESS'
      })
      return runtime
    } catch (error) {
      removeIfPresent(temporaryDatabase)
      removeIfPresent(`${temporaryDatabase}-wal`)
      removeIfPresent(`${temporaryDatabase}-shm`)
      removeIfPresent(temporaryMetadata)
      this.logger.write({
        operation: 'RESTORE',
        selectedBackup: resolved.candidate.id,
        result: 'FAILED'
      })
      throw new Error('恢复未完成。异常数据库与备份均已保留，请重试或退出应用。', { cause: error })
    }
  }

  close(): void {
    this.runtime?.storage.close()
    this.runtime = null
  }

  private async openAndValidate(paths: StoragePaths): Promise<ReadyStorageRuntime> {
    const storage = new SqliteStorage(paths, this.backups)
    try {
      await storage.initialize()
      const repository = new SQLiteProjectRepository(storage)
      await repository.list()
      await repository.listAllNodes()
      return { storage, repository }
    } catch (error) {
      storage.close(false)
      throw error
    }
  }

  private quarantineCurrentDatabase(): string | null {
    if (!existsSync(this.paths.databaseFile)) return null
    mkdirSync(this.paths.recoveryDirectory, { recursive: true })
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
    const target = join(this.paths.recoveryDirectory, `corrupt-${stamp}.db`)
    copyFileSync(this.paths.databaseFile, target)
    for (const suffix of ['-wal', '-shm']) {
      const source = `${this.paths.databaseFile}${suffix}`
      if (existsSync(source)) copyFileSync(source, `${target}${suffix}`)
    }
    return basename(target)
  }

  private rotateQuarantine(): void {
    const files = readdirSync(this.paths.recoveryDirectory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^corrupt-.*\.db$/.test(entry.name))
      .map((entry) => ({
        name: entry.name,
        modifiedAt: statSync(join(this.paths.recoveryDirectory, entry.name)).mtimeMs
      }))
      .sort((left, right) => right.modifiedAt - left.modifiedAt)
    for (const file of files.slice(5)) removeIfPresent(join(this.paths.recoveryDirectory, file.name))
  }

  private writeRecoveryReport(selectedBackup: string, quarantineFile: string | null, result: string): void {
    mkdirSync(this.paths.recoveryDirectory, { recursive: true })
    writeFileSync(join(this.paths.recoveryDirectory, 'recovery-report.json'), `${JSON.stringify({
      time: Date.now(),
      selectedBackup,
      quarantineFile,
      result
    }, null, 2)}\n`, 'utf8')
  }
}

function classifyStartupProblem(error: unknown, candidateCount: number): StorageProblemKind {
  if (candidateCount === 0) return 'NO_VALID_BACKUP'
  if (error instanceof Error && /migration|schema|user_version|ledger/i.test(error.message)) return 'MIGRATION_FAILED'
  if (error instanceof Error && /health|quick_check|malformed|corrupt/i.test(error.message)) return 'HEALTH_CHECK_FAILED'
  if (error instanceof Error && /open|database|file/i.test(error.message)) return 'DATABASE_UNREADABLE'
  return 'UNKNOWN'
}

function userMessageFor(problem: ReturnType<typeof classifyStartupProblem>): string {
  if (problem === 'MIGRATION_FAILED') return '数据库升级未能安全完成。请选择一份已验证备份恢复，或退出应用。'
  if (problem === 'NO_VALID_BACKUP') return '当前数据读取异常，且没有可自动恢复的有效备份。请退出应用并保留现有数据以便诊断。'
  if (problem === 'HEALTH_CHECK_FAILED') return '数据库完整性检查未通过。请选择一份已验证备份恢复。'
  if (problem === 'DATABASE_UNREADABLE') return 'Project Spine 无法安全读取当前数据。请选择一份已验证备份恢复。'
  return '当前数据读取异常。请选择一份已验证备份恢复，或退出应用。'
}

function removeIfPresent(filePath: string): void {
  if (existsSync(filePath)) unlinkSync(filePath)
}

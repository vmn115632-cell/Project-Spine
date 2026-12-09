import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  statfsSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

import Database from 'better-sqlite3'

import { assertHealthyDatabase } from './sqlite/databaseHealth'
import { inspectMigrationPlan } from './sqlite/migration'
import { SQLITE_MIGRATIONS } from './sqlite/migrations'
import { resolveStoragePaths } from './sqlite/storagePaths'
import type { SqliteStorage } from './sqlite/sqliteStorage'
import type { DataRootLocator } from './dataRootLocator'

export class DataRootMigrationService {
  constructor(
    private readonly locator: DataRootLocator,
    private readonly currentRoot: string,
    private readonly storage: SqliteStorage,
    private readonly flushUiState: () => Promise<void>
  ) {}

  async migrate(targetRoot: string): Promise<void> {
    const inspected = this.locator.inspectTarget(targetRoot, this.currentRoot)
    if (inspected.kind === 'SAME') throw new Error('所选目录就是当前业务数据目录，无需迁移。')
    if (inspected.kind === 'EXISTING') throw new Error('目标中已有 Project Spine 数据，请改用“使用已有数据”。')
    await this.flushUiState()
    await this.storage.waitForBackgroundTasks()
    await this.storage.createProtectiveBackup()
    // Keep the temporary SQLite path ASCII-only. Some native SQLite builds on
    // Windows can mis-handle a non-ASCII intermediate filename even though the
    // final directory itself is a valid Unicode path.
    const workingRoot = join(dirname(inspected.path), `.project-spine-migration-${randomUUID()}`)
    this.ensureCapacityAndWritable(workingRoot)
    this.locator.writeMigrationState(this.currentRoot, inspected.path, 'COPYING')
    this.storage.beginDataMigration()
    try {
      const source = resolveStoragePaths(this.currentRoot)
      const target = resolveStoragePaths(workingRoot)
      mkdirSync(target.dataDirectory, { recursive: true })
      await this.storage.snapshotDatabase(target.databaseFile)
      for (const [from, to] of [
        [source.backupDirectory, target.backupDirectory],
        [source.recoveryDirectory, target.recoveryDirectory],
        [source.logDirectory, target.logDirectory]
      ] as const) {
        if (existsSync(from)) cpSync(from, to, { recursive: true, errorOnExist: true })
      }
      if (existsSync(source.metadataFile)) copyFileSync(source.metadataFile, target.metadataFile)
      this.validateDataRoot(workingRoot)
      this.locator.writeMigrationState(this.currentRoot, inspected.path, 'VERIFIED')
      if (existsSync(inspected.path)) rmdirSync(inspected.path)
      renameSync(workingRoot, inspected.path)
      this.locator.setActiveRoot(inspected.path)
      this.locator.clearMigrationState()
    } catch (error) {
      this.storage.resumeAfterDataMigrationFailure()
      if (existsSync(workingRoot)) rmSync(workingRoot, { recursive: true, force: true })
      throw error
    }
  }

  useExisting(targetRoot: string): void {
    const inspected = this.locator.inspectTarget(targetRoot, this.currentRoot)
    if (inspected.kind === 'SAME') throw new Error('所选目录就是当前业务数据目录，无需重新连接。')
    if (inspected.kind !== 'EXISTING') throw new Error('所选目录不是可识别的 Project Spine 数据目录。')
    this.validateDataRoot(inspected.path)
    this.locator.setActiveRoot(inspected.path)
  }

  private validateDataRoot(root: string): void {
    const paths = resolveStoragePaths(root)
    const database = new Database(paths.databaseFile, { readonly: true, fileMustExist: true })
    try {
      assertHealthyDatabase(database)
      inspectMigrationPlan(database, SQLITE_MIGRATIONS)
      const projectCount = Number(database.prepare('SELECT COUNT(*) FROM projects').pluck().get())
      const orphanCount = Number(database.prepare(`
        SELECT COUNT(*) FROM nodes n LEFT JOIN projects p ON p.id = n.project_id WHERE p.id IS NULL
      `).pluck().get())
      if (!Number.isInteger(projectCount) || orphanCount !== 0) throw new Error('目标数据的项目聚合校验失败。')
    } finally {
      database.close()
    }
  }

  private ensureCapacityAndWritable(workingRoot: string): void {
    const parent = dirname(workingRoot)
    mkdirSync(parent, { recursive: true })
    const requiredBytes = businessSize(resolveStoragePaths(this.currentRoot))
    const volume = statfsSync(parent)
    const availableBytes = Number(volume.bavail) * Number(volume.bsize)
    if (availableBytes < requiredBytes + 16 * 1024 * 1024) throw new Error('目标磁盘可用空间不足。')
    mkdirSync(workingRoot)
  }
}

function businessSize(paths: ReturnType<typeof resolveStoragePaths>): number {
  return [paths.dataDirectory, paths.backupDirectory, paths.recoveryDirectory, paths.logDirectory, paths.metadataFile]
    .reduce((total, target) => total + pathSize(target), 0)
}

function pathSize(target: string): number {
  if (!existsSync(target)) return 0
  const stats = statSync(target)
  if (stats.isFile()) return stats.size
  return readdirSync(target).reduce((total, entry) => total + pathSize(join(target, entry)), 0)
}

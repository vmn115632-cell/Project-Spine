import Database from 'better-sqlite3'

import type { StorageAdapter, StorageHealth } from '../storageAdapter'
import { inspectMigrationPlan, runMigrations } from './migration'
import { SQLITE_MIGRATIONS } from './migrations'
import { assertHealthyDatabase } from './databaseHealth'
import type { BackupType, BackupCreationResult } from './backupService'
import {
  prepareStorageDirectories,
  updateStorageMetadata,
  type StoragePaths
} from './storagePaths'
import {
  AsyncSqliteWriteExecutor,
  type SqliteWriteStatement
} from './asyncWriteExecutor'

export class SqliteStorage implements StorageAdapter {
  private database: Database.Database | null = null
  private health: StorageHealth | null = null

  private backgroundBackup: Promise<unknown> | null = null
  private postWriteTimer: ReturnType<typeof setTimeout> | null = null
  private pendingDomainWrite = false
  private asyncWriteExecutor: AsyncSqliteWriteExecutor | null = null
  private readonly pendingAsyncWrites = new Set<Promise<void>>()
  private readonly pendingDomainAsyncWrites = new Set<Promise<void>>()
  private writesPaused = false

  constructor(
    private readonly paths: StoragePaths,
    private readonly backupService?: {
      create(
        database: Database.Database,
        type: BackupType,
        schemaVersion: number,
        context?: { migrationId?: number }
      ): Promise<BackupCreationResult>
      createAutomaticIfDue(database: Database.Database, schemaVersion: number): Promise<BackupCreationResult | null>
    }
  ) {}

  async initialize(): Promise<StorageHealth> {
    if (this.database !== null && this.health !== null) return this.health

    prepareStorageDirectories(this.paths)
    const database = new Database(this.paths.databaseFile)

    try {
      database.pragma('foreign_keys = ON')
      database.pragma('busy_timeout = 5000')
      const journalMode = String(database.pragma('journal_mode = WAL', { simple: true }))
      database.pragma('synchronous = FULL')

      assertHealthyDatabase(database)
      const plan = inspectMigrationPlan(database, SQLITE_MIGRATIONS)
      if (plan.currentVersion > 0 && plan.pendingMigrations.length > 0) {
        if (!this.backupService) {
          throw new Error('A verified pre-migration backup service is required before migration.')
        }
        await this.backupService.create(database, 'PRE_MIGRATION', plan.currentVersion, {
          migrationId: plan.pendingMigrations[0]?.version
        })
      }
      const migration = runMigrations(database, SQLITE_MIGRATIONS)
      assertHealthyDatabase(database)
      const health: StorageHealth = {
        schemaVersion: migration.schemaVersion,
        appliedMigrations: migration.appliedMigrations,
        journalMode,
        synchronous: database.pragma('synchronous', { simple: true }) as number,
        foreignKeys: database.pragma('foreign_keys', { simple: true }) === 1,
        busyTimeout: database.pragma('busy_timeout', { simple: true }) as number
      }

      updateStorageMetadata(this.paths, health.schemaVersion)
      this.database = database
      this.health = health
      return health
    } catch (error) {
      database.close()
      throw error
    }
  }

  markDomainWrite(): void {
    this.pendingDomainWrite = true
    if (this.postWriteTimer) clearTimeout(this.postWriteTimer)
    this.postWriteTimer = setTimeout(() => {
      this.postWriteTimer = null
      void this.runPostWriteMaintenance()
    }, 1_000)
  }

  async createAutomaticBackupIfDue(): Promise<void> {
    if (!this.backupService) return
    const database = this.requireOpenDatabase()
    await this.backupService.createAutomaticIfDue(database, this.health?.schemaVersion ?? 0)
  }

  async createProtectiveBackup(): Promise<void> {
    if (!this.backupService) throw new Error('保护备份服务不可用。')
    await this.waitForBackgroundTasks()
    await this.backupService.create(
      this.requireOpenDatabase(),
      'PROTECTIVE',
      this.health?.schemaVersion ?? 0
    )
  }

  async waitForBackgroundTasks(): Promise<void> {
    if (this.postWriteTimer) {
      clearTimeout(this.postWriteTimer)
      this.postWriteTimer = null
    }
    while (this.pendingAsyncWrites.size > 0 || this.pendingDomainWrite || this.backgroundBackup) {
      if (this.pendingAsyncWrites.size > 0) {
        await Promise.all(this.pendingAsyncWrites)
      }
      await this.runPostWriteMaintenance()
      await this.backgroundBackup
    }
  }

  beginDataMigration(): void {
    this.writesPaused = true
  }

  resumeAfterDataMigrationFailure(): void {
    this.writesPaused = false
  }

  async snapshotDatabase(targetFile: string): Promise<void> {
    await this.waitForBackgroundTasks()
    await this.requireOpenDatabase().backup(targetFile)
  }

  isOpen(): boolean {
    return this.database?.open ?? false
  }

  read<T>(operation: (database: Database.Database) => T): T {
    return operation(this.requireOpenDatabase())
  }

  transaction<T>(operation: (database: Database.Database) => T): T {
    if (this.writesPaused) throw new Error('数据位置迁移进行中，暂时不能写入。')
    const database = this.requireOpenDatabase()
    return database.transaction(() => operation(database))()
  }

  async executeAsyncTransaction(
    statements: readonly SqliteWriteStatement[],
    category: 'domain' | 'ui' = 'domain'
  ): Promise<void> {
    if (this.writesPaused) throw new Error('数据位置迁移进行中，暂时不能写入。')
    this.requireOpenDatabase()
    this.asyncWriteExecutor ??= new AsyncSqliteWriteExecutor(this.paths.databaseFile)
    const write = this.asyncWriteExecutor.execute(statements)
    this.pendingAsyncWrites.add(write)
    if (category === 'domain') this.pendingDomainAsyncWrites.add(write)
    try {
      await write
    } finally {
      this.pendingAsyncWrites.delete(write)
      this.pendingDomainAsyncWrites.delete(write)
    }
  }

  async waitForDomainWrites(): Promise<void> {
    while (this.pendingDomainAsyncWrites.size > 0) {
      await Promise.all(this.pendingDomainAsyncWrites)
    }
  }

  close(cleanExit = true): void {
    if (this.database === null) return

    if (this.postWriteTimer) {
      clearTimeout(this.postWriteTimer)
      this.postWriteTimer = null
    }

    const database = this.database
    const schemaVersion = this.health?.schemaVersion ?? 0
    const hadPendingDomainWrite = this.pendingDomainWrite
    this.pendingDomainWrite = false
    this.asyncWriteExecutor?.close()
    this.asyncWriteExecutor = null
    this.database = null
    this.health = null

    if (database.open) {
      try {
        database.pragma('wal_checkpoint(TRUNCATE)')
      } finally {
        database.close()
      }
      if (cleanExit) {
        try {
          updateStorageMetadata(this.paths, schemaVersion, {
            cleanExit: true,
            successfulWrite: hadPendingDomainWrite
          })
        } catch {
          // Connection closure must complete even when non-domain metadata cannot be updated.
        }
      }
    }
  }

  closeForApplicationShutdown(): void {
    if (this.database === null) return

    if (this.postWriteTimer) {
      clearTimeout(this.postWriteTimer)
      this.postWriteTimer = null
    }

    this.pendingDomainWrite = false
    this.asyncWriteExecutor?.terminateWithoutWaiting()
    this.asyncWriteExecutor = null
    this.database = null
    this.health = null

    // The metadata writer performs synchronous durability work and can be delayed
    // by Windows filesystem scanning. Domain transactions are already committed;
    // startup health checks safely handle an absent clean-exit marker.
  }

  private requireOpenDatabase(): Database.Database {
    if (this.database === null || !this.database.open) {
      throw new Error('SQLite storage is not open.')
    }
    return this.database
  }

  private async runPostWriteMaintenance(): Promise<void> {
    if (this.backgroundBackup) {
      await this.backgroundBackup
      return
    }
    if (!this.pendingDomainWrite || this.database === null) return

    this.pendingDomainWrite = false
    const database = this.database
    const schemaVersion = this.health?.schemaVersion ?? 0
    this.backgroundBackup = (async () => {
      try {
        updateStorageMetadata(this.paths, schemaVersion, { successfulWrite: true })
      } catch {
        // The committed domain transaction remains authoritative if metadata cannot be refreshed.
      }
      if (this.backupService) {
        await this.backupService.createAutomaticIfDue(database, schemaVersion).catch(() => undefined)
      }
    })().finally(() => {
      this.backgroundBackup = null
      if (this.pendingDomainWrite && !this.postWriteTimer) {
        this.postWriteTimer = setTimeout(() => {
          this.postWriteTimer = null
          void this.runPostWriteMaintenance()
        }, 1_000)
      }
    })
    await this.backgroundBackup
  }
}

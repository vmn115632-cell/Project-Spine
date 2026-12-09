import type Database from 'better-sqlite3'

export interface StorageHealth {
  schemaVersion: number
  appliedMigrations: number[]
  journalMode: string
  synchronous: number
  foreignKeys: boolean
  busyTimeout: number
}

export interface StorageAdapter {
  initialize(): Promise<StorageHealth>
  isOpen(): boolean
  read<T>(operation: (database: Database.Database) => T): T
  transaction<T>(operation: (database: Database.Database) => T): T
  close(cleanExit?: boolean): void
}

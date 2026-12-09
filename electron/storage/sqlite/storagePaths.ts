import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  copyFileSync,
  fsyncSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export interface StoragePaths {
  rootDirectory: string
  dataDirectory: string
  databaseFile: string
  backupDirectory: string
  recoveryDirectory: string
  logDirectory: string
  metadataFile: string
}

export interface StorageMetadata {
  storageInstanceId: string
  createdAt: number
  schemaVersion: number
  lastCleanExitAt: number | null
  lastSuccessfulBackupAt: number | null
  lastSuccessfulWriteAt: number | null
}

export class StorageRecoveryRequiredError extends Error {
  constructor() {
    super('Existing storage evidence requires recovery before a new database can be created.')
    this.name = 'StorageRecoveryRequiredError'
  }
}

export function resolveStoragePaths(userDataDirectory: string): StoragePaths {
  const dataDirectory = join(userDataDirectory, 'data')

  return {
    rootDirectory: userDataDirectory,
    dataDirectory,
    databaseFile: join(dataDirectory, 'project-spine.db'),
    backupDirectory: join(userDataDirectory, 'backups'),
    recoveryDirectory: join(userDataDirectory, 'recovery'),
    logDirectory: join(userDataDirectory, 'logs'),
    metadataFile: join(userDataDirectory, 'storage-meta.json')
  }
}

export function prepareStorageDirectories(paths: StoragePaths): void {
  if (!existsSync(paths.databaseFile) && hasRecoverableStorageEvidence(paths)) {
    throw new StorageRecoveryRequiredError()
  }

  for (const directory of [
    paths.rootDirectory,
    paths.dataDirectory,
    paths.backupDirectory,
    paths.recoveryDirectory,
    paths.logDirectory
  ]) {
    mkdirSync(directory, { recursive: true })
  }
}

export function updateStorageMetadata(
  paths: StoragePaths,
  schemaVersion: number,
  changes: { cleanExit?: boolean; successfulBackup?: boolean; successfulWrite?: boolean } = {}
): void {
  const previous = readMetadata(paths.metadataFile)
  const metadata: StorageMetadata = {
    storageInstanceId: previous?.storageInstanceId ?? randomUUID(),
    createdAt: previous?.createdAt ?? Date.now(),
    schemaVersion,
    lastCleanExitAt: changes.cleanExit ? Date.now() : previous?.lastCleanExitAt ?? null,
    lastSuccessfulBackupAt: changes.successfulBackup ? Date.now() : previous?.lastSuccessfulBackupAt ?? null,
    lastSuccessfulWriteAt: changes.successfulWrite ? Date.now() : previous?.lastSuccessfulWriteAt ?? null
  }
  writeJsonAtomically(paths.metadataFile, metadata)
}

function hasRecoverableStorageEvidence(paths: StoragePaths): boolean {
  if (
    existsSync(paths.metadataFile) ||
    existsSync(`${paths.metadataFile}.tmp`) ||
    existsSync(`${paths.databaseFile}-wal`) ||
    existsSync(`${paths.databaseFile}-shm`)
  ) {
    return true
  }

  return [paths.backupDirectory, paths.recoveryDirectory].some((directory) => {
    if (!existsSync(directory)) return false
    return readdirSync(directory, { withFileTypes: true }).some(
      (entry) => entry.isFile() && /\.(db|sqlite|sqlite3)(?:[-.]|$)/i.test(entry.name)
    )
  })
}

function readMetadata(filePath: string): StorageMetadata | null {
  if (!existsSync(filePath)) return null

  const value: unknown = JSON.parse(readFileSync(filePath, 'utf8'))
  if (
    typeof value !== 'object' ||
    value === null ||
    !('storageInstanceId' in value) ||
    typeof value.storageInstanceId !== 'string' ||
    !('createdAt' in value) ||
    typeof value.createdAt !== 'number' ||
    !('schemaVersion' in value) ||
    typeof value.schemaVersion !== 'number' ||
    !('lastCleanExitAt' in value) ||
    (value.lastCleanExitAt !== null && typeof value.lastCleanExitAt !== 'number') ||
    ('lastSuccessfulBackupAt' in value && value.lastSuccessfulBackupAt !== null && typeof value.lastSuccessfulBackupAt !== 'number') ||
    ('lastSuccessfulWriteAt' in value && value.lastSuccessfulWriteAt !== null && typeof value.lastSuccessfulWriteAt !== 'number')
  ) {
    throw new Error('Storage metadata is invalid.')
  }

  return {
    ...(value as Omit<StorageMetadata, 'lastSuccessfulBackupAt' | 'lastSuccessfulWriteAt'>),
    lastSuccessfulBackupAt:
      'lastSuccessfulBackupAt' in value && typeof value.lastSuccessfulBackupAt === 'number'
        ? value.lastSuccessfulBackupAt
        : null,
    lastSuccessfulWriteAt:
      'lastSuccessfulWriteAt' in value && typeof value.lastSuccessfulWriteAt === 'number'
        ? value.lastSuccessfulWriteAt
        : null
  }
}

export function readStorageMetadata(paths: StoragePaths): StorageMetadata | null {
  return readMetadata(paths.metadataFile)
}

function writeJsonAtomically(filePath: string, value: StorageMetadata): void {
  const temporaryPath = `${filePath}.tmp`
  const file = openSync(temporaryPath, 'w')
  try {
    writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
    fsyncSync(file)
  } finally {
    closeSync(file)
  }
  try {
    renameSync(temporaryPath, filePath)
  } catch (error) {
    if (!isCrossDeviceError(error)) throw error

    copyFileSync(temporaryPath, filePath)
    const destination = openSync(filePath, 'r+')
    try {
      fsyncSync(destination)
    } finally {
      closeSync(destination)
    }
    unlinkSync(temporaryPath)
  }
}

function isCrossDeviceError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error && error.code === 'EXDEV'
}

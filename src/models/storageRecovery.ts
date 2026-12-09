export const STORAGE_STARTUP_STATE_CHANNEL = 'storage:get-startup-state'
export const STORAGE_RESTORE_CHANNEL = 'storage:restore'

export type StorageProblemKind =
  | 'DATABASE_UNREADABLE'
  | 'MIGRATION_FAILED'
  | 'HEALTH_CHECK_FAILED'
  | 'NO_VALID_BACKUP'
  | 'UNKNOWN'

export interface RecoveryCandidateDTO {
  id: string
  timestamp: number
  schemaVersion: number
  sizeBytes: number
  type: 'AUTOMATIC' | 'PRE_MIGRATION' | 'PROTECTIVE'
}

export type StorageStartupState =
  | { status: 'READY' }
  | {
      status: 'RECOVERY_REQUIRED'
      health: 'RECOVERABLE_PROBLEM' | 'FATAL_UNKNOWN'
      problem: StorageProblemKind
      message: string
      candidates: RecoveryCandidateDTO[]
    }

export interface RestoreStorageInput {
  candidateId: string
  confirmed: boolean
}

export interface RestoreStorageResult {
  status: 'RESTORED'
  message: string
}

export interface StorageRecoveryBridge {
  getStorageStartupState(): Promise<StorageStartupState>
  restoreStorage(input: RestoreStorageInput): Promise<RestoreStorageResult>
}

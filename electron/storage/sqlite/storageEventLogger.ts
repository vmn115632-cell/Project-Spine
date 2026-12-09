import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { StoragePaths } from './storagePaths'

export interface StorageEvent {
  operation: string
  schemaVersion?: number
  migrationId?: number
  healthCheck?: string
  selectedBackup?: string
  result: string
}

export class StorageEventLogger {
  constructor(private readonly paths: StoragePaths) {}

  write(event: StorageEvent): void {
    try {
      mkdirSync(this.paths.logDirectory, { recursive: true })
      appendFileSync(join(this.paths.logDirectory, 'app.log'), `${JSON.stringify({
        time: Date.now(),
        ...event
      })}\n`, 'utf8')
    } catch {
      // Logging must never replace the original storage result or block recovery.
    }
  }
}

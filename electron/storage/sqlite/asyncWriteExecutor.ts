import { Worker } from 'node:worker_threads'

export interface SqliteWriteStatement {
  sql: string
  parameters?: Record<string, string | number | null>
}

interface PendingRequest {
  resolve: () => void
  reject: (error: Error) => void
}

const WORKER_SOURCE = String.raw`
  const { parentPort, workerData } = require('node:worker_threads')
  const Database = require(workerData.betterSqlite3Path)
  const database = new Database(workerData.databaseFile)
  database.pragma('foreign_keys = ON')
  database.pragma('busy_timeout = 5000')
  database.pragma('synchronous = FULL')

  parentPort.on('message', (message) => {
    if (message.type === 'close') {
      if (database.open) database.close()
      parentPort.postMessage({ type: 'closed' })
      parentPort.close()
      return
    }
    try {
      database.transaction((statements) => {
        for (const statement of statements) {
          const prepared = database.prepare(statement.sql)
          if (statement.parameters === undefined) prepared.run()
          else prepared.run(statement.parameters)
        }
      })(message.statements)
      parentPort.postMessage({ type: 'result', id: message.id })
    } catch (error) {
      parentPort.postMessage({
        type: 'error',
        id: message.id,
        name: error instanceof Error ? error.name : 'Error',
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      })
    }
  })
`

export class AsyncSqliteWriteExecutor {
  private readonly worker: Worker
  private readonly pending = new Map<number, PendingRequest>()
  private nextId = 1
  private closed = false

  constructor(databaseFile: string) {
    this.worker = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData: {
        databaseFile,
        betterSqlite3Path: require.resolve('better-sqlite3')
      }
    })
    this.worker.on('message', (message: unknown) => this.handleMessage(message))
    this.worker.on('error', (error) => this.rejectAll(error))
    this.worker.on('exit', (code) => {
      if (!this.closed) {
        this.rejectAll(new Error(`SQLite write worker exited with code ${code}.`))
      }
    })
  }

  execute(statements: readonly SqliteWriteStatement[]): Promise<void> {
    if (this.closed) return Promise.reject(new Error('SQLite write worker is closed.'))
    const id = this.nextId++
    return new Promise<void>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ type: 'transaction', id, statements })
    })
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.rejectAll(new Error('SQLite write worker was closed.'))
    this.worker.postMessage({ type: 'close' })
    this.worker.unref()
  }

  terminateWithoutWaiting(): void {
    if (!this.closed) {
      this.closed = true
      this.rejectAll(new Error('SQLite write worker was closed.'))
    }
    void this.worker.terminate()
    this.worker.unref()
  }

  private handleMessage(message: unknown): void {
    if (!isWorkerMessage(message) || typeof message.id !== 'number') return
    const request = this.pending.get(message.id)
    if (!request) return
    this.pending.delete(message.id)
    if (message.type === 'result') {
      request.resolve()
      return
    }
    const error = new Error(message.message ?? 'SQLite write worker failed.')
    error.name = message.name ?? 'Error'
    if (message.stack) error.stack = message.stack
    request.reject(error)
  }

  private rejectAll(error: Error): void {
    for (const request of this.pending.values()) request.reject(error)
    this.pending.clear()
  }
}

function isWorkerMessage(value: unknown): value is {
  type: string
  id?: number
  name?: string
  message?: string
  stack?: string
} {
  return typeof value === 'object' && value !== null && 'type' in value &&
    typeof value.type === 'string'
}

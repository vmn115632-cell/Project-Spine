import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { app } from 'electron'

import type {
  MiniWindowControlAction,
  MiniWindowControlTrace
} from '../../src/models/miniWindow'

export type WindowControlStage =
  | 'renderer_pointer'
  | 'renderer_click'
  | 'main_handler_received'
  | 'browser_window_api_called'
  | 'browser_window_api_returned'
  | 'always_on_top_changed'
  | 'minimize_event'
  | 'hide_event'
  | 'before_quit'
  | 'ui_state_flush_done'
  | 'domain_writes_done'
  | 'backup_done'
  | 'closed_event'
  | 'will_quit'

const traceEnabled = !app.isPackaged && process.env.PROJECT_SPINE_WINDOW_CONTROL_TRACE === '1'
let writeChain = Promise.resolve()
let pendingCloseTrace: MiniWindowControlTrace | null = null

function enqueue(entry: Record<string, unknown>): void {
  if (!traceEnabled) return
  const line = JSON.stringify(entry)
  console.info(`[window-control] ${line}`)
  writeChain = writeChain
    .then(async () => {
      const logsDirectory = join(app.getPath('userData'), 'logs')
      await mkdir(logsDirectory, { recursive: true })
      await appendFile(join(logsDirectory, 'window-control-trace.jsonl'), `${line}\n`, 'utf8')
    })
    .catch((error: unknown) => {
      console.warn('Window control trace could not be written.', error)
    })
}

export function recordRendererStages(trace: MiniWindowControlTrace): void {
  recordWindowControlStage(trace, 'renderer_pointer', trace.rendererPointerAt)
  recordWindowControlStage(trace, 'renderer_click', trace.rendererClickAt)
}

export function recordWindowControlStage(
  trace: MiniWindowControlTrace,
  stage: WindowControlStage,
  timestamp = Date.now(),
  details: Record<string, unknown> = {}
): void {
  enqueue({
    traceId: trace.traceId,
    action: trace.action,
    stage,
    timestamp,
    pointerElapsedMs: timestamp - trace.rendererPointerAt,
    clickElapsedMs: timestamp - trace.rendererClickAt,
    ...details
  })
}

export function recordProcessWindowControlStage(
  action: MiniWindowControlAction,
  stage: WindowControlStage,
  trace: MiniWindowControlTrace | null,
  details: Record<string, unknown> = {}
): void {
  if (trace) {
    recordWindowControlStage(trace, stage, Date.now(), details)
    return
  }
  enqueue({ action, stage, timestamp: Date.now(), ...details })
}

export function setPendingCloseTrace(trace: MiniWindowControlTrace): void {
  pendingCloseTrace = trace
}

export function getPendingCloseTrace(): MiniWindowControlTrace | null {
  return pendingCloseTrace
}

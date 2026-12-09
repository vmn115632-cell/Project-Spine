export const MINI_WINDOW_OPEN_CHANNEL = 'window:mini:open' as const
export const MINI_WINDOW_GET_STATE_CHANNEL = 'window:mini:get-state' as const
export const MINI_WINDOW_SET_ALWAYS_ON_TOP_CHANNEL = 'window:mini:set-always-on-top' as const
export const MINI_WINDOW_SET_SIZE_CHANNEL = 'window:mini:set-size' as const
export const MINI_WINDOW_MINIMIZE_CHANNEL = 'window:mini:minimize' as const
export const MINI_WINDOW_CLOSE_CHANNEL = 'window:mini:close' as const
export const MINI_WINDOW_OPEN_MAIN_CHANNEL = 'window:mini:open-main' as const
export const MINI_PROJECT_AGGREGATE_CHANNEL = 'window:mini:get-project-aggregate' as const
export const MINI_PROJECT_LIST_CHANNEL = 'window:mini:list-projects' as const
export const MINI_PROJECT_SWITCH_CHANNEL = 'window:mini:switch-project' as const
export const MINI_PROJECT_AGGREGATE_CHANGED_CHANNEL = 'window:mini:project-aggregate-changed' as const
export const MINI_NODE_QUICK_ACTION_CHANNEL = 'window:mini:node-quick-action' as const
export const MAIN_NODE_NAVIGATION_CHANNEL = 'window:main:navigate-to-node' as const

export const MINI_WINDOW_SIZE_PRESETS = {
  COMPACT: { width: 320, height: 400 },
  COMFORTABLE: { width: 380, height: 560 },
  WIDE: { width: 520, height: 640 }
} as const

export type MiniWindowSizePreset = keyof typeof MINI_WINDOW_SIZE_PRESETS
export type PreferredStartupMode = 'MAIN' | 'MINI'
export type MiniWindowControlAction = 'PIN' | 'MINIMIZE' | 'CLOSE'

export interface MiniWindowControlTrace {
  traceId: string
  action: MiniWindowControlAction
  rendererPointerAt: number
  rendererClickAt: number
}

// Phase 6B.9 reserves one preferred surface. Persistence starts with the Storage phase.
export interface WindowRuntimePreference {
  preferredStartupMode: PreferredStartupMode
  windowState: {
    mainOpen: boolean
    miniOpen: boolean
    miniProjectId: string | null
    miniSizePreset: MiniWindowSizePreset
    miniAlwaysOnTop: boolean
  }
}

export const DEFAULT_WINDOW_RUNTIME_PREFERENCE: WindowRuntimePreference = {
  preferredStartupMode: 'MAIN',
  windowState: {
    mainOpen: true,
    miniOpen: false,
    miniProjectId: null,
    miniSizePreset: 'COMFORTABLE',
    miniAlwaysOnTop: false
  }
}

export interface MiniWindowState {
  isOpen: boolean
  isMinimized?: boolean
  projectId: string | null
  alwaysOnTop: boolean
  sizePreset: MiniWindowSizePreset
  contentSize: {
    width: number
    height: number
  }
  bounds: import('./uiState').WindowBoundsState | null
}

interface MiniQuickActionBase {
  expectedRevision: number
  nodeId: string
}

export interface MiniToggleChecklistCommand extends MiniQuickActionBase {
  type: 'TOGGLE_CHECKLIST'
  itemId: string
  isCompleted: boolean
}

export interface MiniSetStatusCommand extends MiniQuickActionBase {
  type: 'SET_STATUS'
  status: import('./node').ActionStatus
  blockedReason?: string
  decisionResult?: string
}

export interface MiniAppendNoteCommand extends MiniQuickActionBase {
  type: 'APPEND_NOTE'
  note: string
}

export type MiniQuickActionCommand =
  | MiniToggleChecklistCommand
  | MiniSetStatusCommand
  | MiniAppendNoteCommand

export interface MainNodeNavigationRequest {
  projectId: string
  nodeId: string
}

export interface MainMiniWindowBridge {
  openMiniWindow: (projectId: string) => Promise<MiniWindowState>
  onMainNodeNavigation: (
    listener: (request: MainNodeNavigationRequest) => void
  ) => () => void
}

export interface MiniWindowBridge {
  getMiniWindowState: () => Promise<MiniWindowState>
  getMiniProjectAggregate: () => Promise<import('./node').ProjectAggregateDTO | null>
  listMiniProjects: () => Promise<import('./project').ProjectSummaryDTO[]>
  switchMiniProject: (projectId: string) => Promise<{
    windowState: MiniWindowState
    aggregate: import('./node').ProjectAggregateDTO
    projects: import('./project').ProjectSummaryDTO[]
  }>
  setMiniAlwaysOnTop: (value: boolean, trace?: MiniWindowControlTrace) => Promise<MiniWindowState>
  setMiniWindowSize: (preset: MiniWindowSizePreset) => Promise<MiniWindowState>
  minimizeMiniWindow: (trace?: MiniWindowControlTrace) => Promise<MiniWindowState>
  openMainWindow: (nodeId?: string) => Promise<void>
  closeMiniWindow: (trace?: MiniWindowControlTrace) => Promise<void>
  runMiniQuickAction: (
    command: MiniQuickActionCommand
  ) => Promise<import('./node').NodeCommandResult>
  onMiniProjectAggregateChanged: (
    listener: (aggregate: import('./node').ProjectAggregateDTO) => void
  ) => () => void
}

export function isMiniWindowSizePreset(value: unknown): value is MiniWindowSizePreset {
  return typeof value === 'string' && Object.hasOwn(MINI_WINDOW_SIZE_PRESETS, value)
}

export function isMiniWindowControlTrace(value: unknown): value is MiniWindowControlTrace {
  if (typeof value !== 'object' || value === null) return false
  const trace = value as Partial<MiniWindowControlTrace>
  return typeof trace.traceId === 'string' && trace.traceId.length > 0 && trace.traceId.length <= 120 &&
    (trace.action === 'PIN' || trace.action === 'MINIMIZE' || trace.action === 'CLOSE') &&
    typeof trace.rendererPointerAt === 'number' && Number.isFinite(trace.rendererPointerAt) &&
    typeof trace.rendererClickAt === 'number' && Number.isFinite(trace.rendererClickAt)
}

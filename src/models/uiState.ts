import type { MiniWindowSizePreset } from './miniWindow'

export const UI_STATE_VERSION = 1 as const
export const UI_STATE_GET_CHANNEL = 'ui-state:get' as const
export const UI_STATE_UPDATE_APP_CHANNEL = 'ui-state:update-app' as const
export const UI_STATE_UPDATE_MAIN_CHANNEL = 'ui-state:update-main' as const
export const UI_STATE_UPDATE_MINI_CHANNEL = 'ui-state:update-mini' as const

export type WorkspaceSurface = 'MAIN' | 'MINI'
export type BuilderViewMode = 'TREE' | 'CANVAS'

export interface WindowBoundsState {
  x: number
  y: number
  width: number
  height: number
}

export interface MainProjectUiState {
  projectRevision: number
  selectedNodeId: string | null
  expandedNodeIds: string[]
  viewMode: BuilderViewMode
  detailCollapsed: boolean
  splitRatio: number
}

export interface MiniProjectUiState {
  projectRevision: number
  currentNodeId: string | null
  structureKey: string
  selectedNodeId: string | null
  expandedNodeIds: string[]
  scrollTop: number
}

export interface MiniWindowUiState {
  sizePreset: MiniWindowSizePreset
  alwaysOnTop: boolean
  bounds: WindowBoundsState | null
}

export interface WorkspaceUiStateV1 {
  version: typeof UI_STATE_VERSION
  lastSurface: WorkspaceSurface
  lastOpenedProjectId: string | null
  mainByProject: Record<string, MainProjectUiState>
  miniByProject: Record<string, MiniProjectUiState>
  miniWindow: MiniWindowUiState
}

export interface AppUiStatePatch {
  lastSurface?: WorkspaceSurface
  lastOpenedProjectId?: string | null
}

export interface MainUiStateUpdate {
  projectId: string
  state: MainProjectUiState
}

export interface MiniUiStateUpdate {
  projectId: string
  state: MiniProjectUiState
}

export interface UiStateBridge {
  getWorkspaceUiState: () => Promise<WorkspaceUiStateV1>
  updateAppUiState: (patch: AppUiStatePatch) => Promise<void>
  updateMainUiState: (update: MainUiStateUpdate) => Promise<void>
  updateMiniUiState: (update: MiniUiStateUpdate) => Promise<void>
}

export const DEFAULT_SPLIT_RATIO = 60
export const MIN_SPLIT_RATIO = 40
export const MAX_SPLIT_RATIO = 70

export function createDefaultWorkspaceUiState(): WorkspaceUiStateV1 {
  return {
    version: UI_STATE_VERSION,
    lastSurface: 'MAIN',
    lastOpenedProjectId: null,
    mainByProject: {},
    miniByProject: {},
    miniWindow: {
      sizePreset: 'COMFORTABLE',
      alwaysOnTop: false,
      bounds: null
    }
  }
}

export function clampSplitRatio(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_SPLIT_RATIO
  return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, value))
}

export function normalizeWorkspaceUiState(value: unknown): WorkspaceUiStateV1 {
  const fallback = createDefaultWorkspaceUiState()
  if (!isRecord(value) || value.version !== UI_STATE_VERSION) return fallback

  return {
    version: UI_STATE_VERSION,
    lastSurface: value.lastSurface === 'MINI' ? 'MINI' : 'MAIN',
    lastOpenedProjectId: stringOrNull(value.lastOpenedProjectId),
    mainByProject: normalizeMainProjects(value.mainByProject),
    miniByProject: normalizeMiniProjects(value.miniByProject),
    miniWindow: normalizeMiniWindow(value.miniWindow)
  }
}

function normalizeMainProjects(value: unknown): Record<string, MainProjectUiState> {
  if (!isRecord(value)) return {}
  return Object.fromEntries(Object.entries(value).flatMap(([projectId, candidate]) => {
    if (!projectId || !isRecord(candidate)) return []
    return [[projectId, {
      projectRevision: nonNegativeInteger(candidate.projectRevision),
      selectedNodeId: stringOrNull(candidate.selectedNodeId),
      expandedNodeIds: stringArray(candidate.expandedNodeIds),
      viewMode: candidate.viewMode === 'CANVAS' ? 'CANVAS' : 'TREE',
      detailCollapsed: candidate.detailCollapsed === true,
      splitRatio: clampSplitRatio(candidate.splitRatio)
    } satisfies MainProjectUiState]]
  }))
}

function normalizeMiniProjects(value: unknown): Record<string, MiniProjectUiState> {
  if (!isRecord(value)) return {}
  return Object.fromEntries(Object.entries(value).flatMap(([projectId, candidate]) => {
    if (!projectId || !isRecord(candidate)) return []
    return [[projectId, {
      projectRevision: nonNegativeInteger(candidate.projectRevision),
      currentNodeId: stringOrNull(candidate.currentNodeId),
      structureKey: typeof candidate.structureKey === 'string' ? candidate.structureKey : '',
      selectedNodeId: stringOrNull(candidate.selectedNodeId),
      expandedNodeIds: stringArray(candidate.expandedNodeIds),
      scrollTop: nonNegativeNumber(candidate.scrollTop)
    } satisfies MiniProjectUiState]]
  }))
}

function normalizeMiniWindow(value: unknown): MiniWindowUiState {
  if (!isRecord(value)) return createDefaultWorkspaceUiState().miniWindow
  const sizePreset = value.sizePreset === 'COMPACT' || value.sizePreset === 'WIDE'
    ? value.sizePreset
    : 'COMFORTABLE'
  return {
    sizePreset,
    alwaysOnTop: value.alwaysOnTop === true,
    bounds: normalizeBounds(value.bounds)
  }
}

function normalizeBounds(value: unknown): WindowBoundsState | null {
  if (!isRecord(value)) return null
  const numbers = [value.x, value.y, value.width, value.height]
  if (!numbers.every((item) => typeof item === 'number' && Number.isFinite(item))) return null
  const [x, y, width, height] = numbers as number[]
  if (width < 200 || width > 2_000 || height < 240 || height > 2_000) return null
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0))]
}

function nonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0
}

function nonNegativeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

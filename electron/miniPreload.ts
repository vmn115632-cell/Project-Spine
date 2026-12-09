import { contextBridge, ipcRenderer } from 'electron'

import type {
  MiniQuickActionCommand,
  MiniWindowControlTrace,
  MiniWindowBridge,
  MiniWindowSizePreset,
  MiniWindowState
} from '../src/models/miniWindow'
import type { ProjectAggregateDTO } from '../src/models/node'
import type {
  AppUiStatePatch,
  MiniUiStateUpdate,
  UiStateBridge,
  WorkspaceUiStateV1
} from '../src/models/uiState'
import type {
  ApplyDataLocationInput,
  DataLocationBridge
} from '../src/models/dataLocation'

type DataLocationChannels = typeof import('../src/models/dataLocation')
const DATA_LOCATION_APPLY_CHANNEL: DataLocationChannels['DATA_LOCATION_APPLY_CHANNEL'] = 'data-location:apply'
const DATA_LOCATION_GET_CHANNEL: DataLocationChannels['DATA_LOCATION_GET_CHANNEL'] = 'data-location:get'
const DATA_LOCATION_OPEN_CHANNEL: DataLocationChannels['DATA_LOCATION_OPEN_CHANNEL'] = 'data-location:open'
const DATA_LOCATION_SELECT_CHANNEL: DataLocationChannels['DATA_LOCATION_SELECT_CHANNEL'] = 'data-location:select'

type UiStateChannels = typeof import('../src/models/uiState')
const UI_STATE_GET_CHANNEL: UiStateChannels['UI_STATE_GET_CHANNEL'] = 'ui-state:get'
const UI_STATE_UPDATE_APP_CHANNEL: UiStateChannels['UI_STATE_UPDATE_APP_CHANNEL'] = 'ui-state:update-app'
const UI_STATE_UPDATE_MINI_CHANNEL: UiStateChannels['UI_STATE_UPDATE_MINI_CHANNEL'] = 'ui-state:update-mini'

type MiniWindowChannels = typeof import('../src/models/miniWindow')
const MINI_WINDOW_CLOSE_CHANNEL: MiniWindowChannels['MINI_WINDOW_CLOSE_CHANNEL'] =
  'window:mini:close'
const MINI_WINDOW_GET_STATE_CHANNEL: MiniWindowChannels['MINI_WINDOW_GET_STATE_CHANNEL'] =
  'window:mini:get-state'
const MINI_WINDOW_SET_ALWAYS_ON_TOP_CHANNEL: MiniWindowChannels['MINI_WINDOW_SET_ALWAYS_ON_TOP_CHANNEL'] =
  'window:mini:set-always-on-top'
  const MINI_WINDOW_SET_SIZE_CHANNEL: MiniWindowChannels['MINI_WINDOW_SET_SIZE_CHANNEL'] =
  'window:mini:set-size'
const MINI_WINDOW_MINIMIZE_CHANNEL: MiniWindowChannels['MINI_WINDOW_MINIMIZE_CHANNEL'] =
  'window:mini:minimize'
const MINI_WINDOW_OPEN_MAIN_CHANNEL: MiniWindowChannels['MINI_WINDOW_OPEN_MAIN_CHANNEL'] =
  'window:mini:open-main'
const MINI_PROJECT_AGGREGATE_CHANNEL: MiniWindowChannels['MINI_PROJECT_AGGREGATE_CHANNEL'] =
  'window:mini:get-project-aggregate'
const MINI_PROJECT_AGGREGATE_CHANGED_CHANNEL: MiniWindowChannels['MINI_PROJECT_AGGREGATE_CHANGED_CHANNEL'] =
  'window:mini:project-aggregate-changed'
const MINI_PROJECT_LIST_CHANNEL: MiniWindowChannels['MINI_PROJECT_LIST_CHANNEL'] =
  'window:mini:list-projects'
const MINI_PROJECT_SWITCH_CHANNEL: MiniWindowChannels['MINI_PROJECT_SWITCH_CHANNEL'] =
  'window:mini:switch-project'
const MINI_NODE_QUICK_ACTION_CHANNEL: MiniWindowChannels['MINI_NODE_QUICK_ACTION_CHANNEL'] =
  'window:mini:node-quick-action'

const bridge: MiniWindowBridge & UiStateBridge & DataLocationBridge = Object.freeze({
  getDataLocation: () => ipcRenderer.invoke(DATA_LOCATION_GET_CHANNEL),
  selectDataLocation: () => ipcRenderer.invoke(DATA_LOCATION_SELECT_CHANNEL),
  applyDataLocation: (input: ApplyDataLocationInput) => ipcRenderer.invoke(DATA_LOCATION_APPLY_CHANNEL, input),
  openDataLocation: () => ipcRenderer.invoke(DATA_LOCATION_OPEN_CHANNEL),
  getWorkspaceUiState: (): Promise<WorkspaceUiStateV1> =>
    ipcRenderer.invoke(UI_STATE_GET_CHANNEL),
  updateAppUiState: (patch: AppUiStatePatch): Promise<void> =>
    ipcRenderer.invoke(UI_STATE_UPDATE_APP_CHANNEL, patch),
  updateMainUiState: (): Promise<void> =>
    Promise.reject(new Error('Mini cannot update Main UI state.')),
  updateMiniUiState: (update: MiniUiStateUpdate): Promise<void> =>
    ipcRenderer.invoke(UI_STATE_UPDATE_MINI_CHANNEL, update),
  getMiniWindowState: (): Promise<MiniWindowState> =>
    ipcRenderer.invoke(MINI_WINDOW_GET_STATE_CHANNEL),
  getMiniProjectAggregate: (): Promise<ProjectAggregateDTO | null> =>
    ipcRenderer.invoke(MINI_PROJECT_AGGREGATE_CHANNEL),
  listMiniProjects: () => ipcRenderer.invoke(MINI_PROJECT_LIST_CHANNEL),
  switchMiniProject: (projectId: string) => ipcRenderer.invoke(MINI_PROJECT_SWITCH_CHANNEL, projectId),
  setMiniAlwaysOnTop: (value: boolean, trace?: MiniWindowControlTrace): Promise<MiniWindowState> =>
    ipcRenderer.invoke(MINI_WINDOW_SET_ALWAYS_ON_TOP_CHANNEL, value, trace),
  setMiniWindowSize: (preset: MiniWindowSizePreset): Promise<MiniWindowState> =>
    ipcRenderer.invoke(MINI_WINDOW_SET_SIZE_CHANNEL, preset),
  minimizeMiniWindow: (trace?: MiniWindowControlTrace): Promise<MiniWindowState> =>
    ipcRenderer.invoke(MINI_WINDOW_MINIMIZE_CHANNEL, trace),
  openMainWindow: (nodeId?: string): Promise<void> =>
    ipcRenderer.invoke(MINI_WINDOW_OPEN_MAIN_CHANNEL, nodeId),
  closeMiniWindow: (trace?: MiniWindowControlTrace): Promise<void> =>
    ipcRenderer.invoke(MINI_WINDOW_CLOSE_CHANNEL, trace),
  runMiniQuickAction: (command: MiniQuickActionCommand) =>
    ipcRenderer.invoke(MINI_NODE_QUICK_ACTION_CHANNEL, command),
  onMiniProjectAggregateChanged: (listener: (aggregate: ProjectAggregateDTO) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, aggregate: ProjectAggregateDTO): void => {
      listener(aggregate)
    }
    ipcRenderer.on(MINI_PROJECT_AGGREGATE_CHANGED_CHANNEL, handler)
    return () => ipcRenderer.removeListener(MINI_PROJECT_AGGREGATE_CHANGED_CHANNEL, handler)
  }
})

contextBridge.exposeInMainWorld('projectSpineMini', bridge)

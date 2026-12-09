import { contextBridge, ipcRenderer } from 'electron'

import {
  PROJECT_BLUEPRINT_IMPORT_CHANNEL,
  type ImportProjectBlueprintInput,
  type ProjectBlueprintImportBridge
} from '../src/models/blueprint'

import {
  RUNTIME_HEALTH_CHANNEL,
  type RuntimeHealth
} from '../src/models/runtime'
import {
  PROJECT_CREATE_CHANNEL,
  PROJECT_DELETE_CHANNEL,
  PROJECT_LIST_CHANNEL,
  PROJECT_UPDATE_CHANNEL,
  type CreateProjectInput,
  type DeleteProjectInput,
  type DeleteProjectResult,
  type ProjectHubBridge,
  type ProjectSummaryDTO,
  type UpdateProjectInput,
  type UpdateProjectResult
} from '../src/models/project'
import {
  NODE_CREATE_CHANNEL,
  NODE_DELETE_CHANNEL,
  NODE_MOVE_CHANNEL,
  NODE_SET_CURRENT_CHANNEL,
  NODE_UPDATE_CHANNEL,
  PROJECT_AGGREGATE_CHANNEL,
  PROJECT_AGGREGATE_CHANGED_CHANNEL,
  type CreateNodeInput,
  type DeleteNodeInput,
  type FrameworkBuilderBridge,
  type MoveNodeInput,
  type NodeCommandResult,
  type ProjectAggregateDTO,
  type SetCurrentNodeInput,
  type UpdateNodeInput
} from '../src/models/node'
import type { ProjectSpineBridge } from '../src/models/runtime'
import {
  STORAGE_RESTORE_CHANNEL,
  STORAGE_STARTUP_STATE_CHANNEL,
  type RestoreStorageInput,
  type RestoreStorageResult,
  type StorageRecoveryBridge,
  type StorageStartupState
} from '../src/models/storageRecovery'
import type {
  MainMiniWindowBridge,
  MainNodeNavigationRequest,
  MiniWindowState
} from '../src/models/miniWindow'
import type {
  AppUiStatePatch,
  MainUiStateUpdate,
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
const UI_STATE_UPDATE_MAIN_CHANNEL: UiStateChannels['UI_STATE_UPDATE_MAIN_CHANNEL'] = 'ui-state:update-main'

type MiniWindowChannels = typeof import('../src/models/miniWindow')
const MINI_WINDOW_OPEN_CHANNEL: MiniWindowChannels['MINI_WINDOW_OPEN_CHANNEL'] =
  'window:mini:open'
const MAIN_NODE_NAVIGATION_CHANNEL: MiniWindowChannels['MAIN_NODE_NAVIGATION_CHANNEL'] =
  'window:main:navigate-to-node'

const bridge: ProjectSpineBridge & ProjectHubBridge & FrameworkBuilderBridge & MainMiniWindowBridge & ProjectBlueprintImportBridge & StorageRecoveryBridge & UiStateBridge & DataLocationBridge = Object.freeze({
  getDataLocation: () => ipcRenderer.invoke(DATA_LOCATION_GET_CHANNEL),
  selectDataLocation: () => ipcRenderer.invoke(DATA_LOCATION_SELECT_CHANNEL),
  applyDataLocation: (input: ApplyDataLocationInput) => ipcRenderer.invoke(DATA_LOCATION_APPLY_CHANNEL, input),
  openDataLocation: () => ipcRenderer.invoke(DATA_LOCATION_OPEN_CHANNEL),
  getWorkspaceUiState: (): Promise<WorkspaceUiStateV1> =>
    ipcRenderer.invoke(UI_STATE_GET_CHANNEL),
  updateAppUiState: (patch: AppUiStatePatch): Promise<void> =>
    ipcRenderer.invoke(UI_STATE_UPDATE_APP_CHANNEL, patch),
  updateMainUiState: (update: MainUiStateUpdate): Promise<void> =>
    ipcRenderer.invoke(UI_STATE_UPDATE_MAIN_CHANNEL, update),
  updateMiniUiState: (): Promise<void> =>
    Promise.reject(new Error('Main cannot update Mini UI state.')),
  getStorageStartupState: (): Promise<StorageStartupState> =>
    ipcRenderer.invoke(STORAGE_STARTUP_STATE_CHANNEL),
  restoreStorage: (input: RestoreStorageInput): Promise<RestoreStorageResult> =>
    ipcRenderer.invoke(STORAGE_RESTORE_CHANNEL, input),
  getRuntimeHealth: (): Promise<RuntimeHealth> => ipcRenderer.invoke(RUNTIME_HEALTH_CHANNEL),
  listProjectSummaries: (): Promise<ProjectSummaryDTO[]> =>
    ipcRenderer.invoke(PROJECT_LIST_CHANNEL),
  createProject: (input: CreateProjectInput): Promise<ProjectSummaryDTO> =>
    ipcRenderer.invoke(PROJECT_CREATE_CHANNEL, input),
  updateProject: (input: UpdateProjectInput): Promise<UpdateProjectResult> =>
    ipcRenderer.invoke(PROJECT_UPDATE_CHANNEL, input),
  deleteProject: (input: DeleteProjectInput): Promise<DeleteProjectResult> =>
    ipcRenderer.invoke(PROJECT_DELETE_CHANNEL, input),
  importProjectBlueprint: (input: ImportProjectBlueprintInput): Promise<ProjectSummaryDTO> =>
    ipcRenderer.invoke(PROJECT_BLUEPRINT_IMPORT_CHANNEL, input),
  getProjectAggregate: (projectId: string): Promise<ProjectAggregateDTO> =>
    ipcRenderer.invoke(PROJECT_AGGREGATE_CHANNEL, projectId),
  createNode: (input: CreateNodeInput): Promise<NodeCommandResult> =>
    ipcRenderer.invoke(NODE_CREATE_CHANNEL, input),
  updateNode: (input: UpdateNodeInput): Promise<NodeCommandResult> =>
    ipcRenderer.invoke(NODE_UPDATE_CHANNEL, input),
  deleteNode: (input: DeleteNodeInput): Promise<NodeCommandResult> =>
    ipcRenderer.invoke(NODE_DELETE_CHANNEL, input),
  moveNode: (input: MoveNodeInput): Promise<NodeCommandResult> =>
    ipcRenderer.invoke(NODE_MOVE_CHANNEL, input),
  setCurrentNode: (input: SetCurrentNodeInput): Promise<NodeCommandResult> =>
    ipcRenderer.invoke(NODE_SET_CURRENT_CHANNEL, input),
  onProjectAggregateChanged: (listener: (aggregate: ProjectAggregateDTO) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, aggregate: ProjectAggregateDTO): void => {
      listener(aggregate)
    }
    ipcRenderer.on(PROJECT_AGGREGATE_CHANGED_CHANNEL, handler)
    return () => ipcRenderer.removeListener(PROJECT_AGGREGATE_CHANGED_CHANNEL, handler)
  },
  openMiniWindow: (projectId: string): Promise<MiniWindowState> =>
    ipcRenderer.invoke(MINI_WINDOW_OPEN_CHANNEL, projectId),
  onMainNodeNavigation: (listener: (request: MainNodeNavigationRequest) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, request: MainNodeNavigationRequest): void => {
      listener(request)
    }
    ipcRenderer.on(MAIN_NODE_NAVIGATION_CHANNEL, handler)
    return () => ipcRenderer.removeListener(MAIN_NODE_NAVIGATION_CHANNEL, handler)
  }
})

contextBridge.exposeInMainWorld('projectSpine', bridge)

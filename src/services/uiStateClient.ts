import type {
  AppUiStatePatch,
  MainUiStateUpdate,
  MiniUiStateUpdate,
  WorkspaceUiStateV1
} from '../models/uiState'

export const uiStateClient = {
  get: (): Promise<WorkspaceUiStateV1> => window.projectSpine.getWorkspaceUiState(),
  updateApp: (patch: AppUiStatePatch): Promise<void> => window.projectSpine.updateAppUiState(patch),
  updateMain: (update: MainUiStateUpdate): Promise<void> => window.projectSpine.updateMainUiState(update),
  updateMini: (update: MiniUiStateUpdate): Promise<void> => window.projectSpineMini.updateMiniUiState(update)
}

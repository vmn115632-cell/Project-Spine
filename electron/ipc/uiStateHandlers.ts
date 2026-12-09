import { ipcMain, type WebContents } from 'electron'

import {
  UI_STATE_GET_CHANNEL,
  UI_STATE_UPDATE_APP_CHANNEL,
  UI_STATE_UPDATE_MAIN_CHANNEL,
  UI_STATE_UPDATE_MINI_CHANNEL,
  type AppUiStatePatch,
  type MainUiStateUpdate,
  type MiniUiStateUpdate,
  type WorkspaceUiStateV1
} from '../../src/models/uiState'
import type { UiStateService } from '../application/uiStateService'

function assertAllowed(sender: WebContents, allowed: readonly (WebContents | null)[]): void {
  if (!allowed.some((candidate) => candidate === sender)) throw new Error('Unauthorized IPC sender')
}

export function registerUiStateHandlers(
  service: UiStateService,
  getMain: () => WebContents | null,
  getMini: () => WebContents | null
): void {
  const allowed = (sender: WebContents): void => assertAllowed(sender, [getMain(), getMini()])
  ipcMain.handle(UI_STATE_GET_CHANNEL, (event): WorkspaceUiStateV1 => {
    allowed(event.sender)
    return service.getState()
  })
  ipcMain.handle(UI_STATE_UPDATE_APP_CHANNEL, (event, patch: AppUiStatePatch): void => {
    allowed(event.sender)
    service.updateApp(patch)
  })
  ipcMain.handle(UI_STATE_UPDATE_MAIN_CHANNEL, (event, update: MainUiStateUpdate): void => {
    assertAllowed(event.sender, [getMain()])
    service.updateMain(update)
  })
  ipcMain.handle(UI_STATE_UPDATE_MINI_CHANNEL, (event, update: MiniUiStateUpdate): void => {
    assertAllowed(event.sender, [getMini()])
    service.updateMini(update)
  })
}

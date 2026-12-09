import { app, BrowserWindow, dialog, ipcMain, shell, type WebContents } from 'electron'

import {
  DATA_LOCATION_APPLY_CHANNEL,
  DATA_LOCATION_GET_CHANNEL,
  DATA_LOCATION_OPEN_CHANNEL,
  DATA_LOCATION_SELECT_CHANNEL,
  type ApplyDataLocationInput,
  type ApplyDataLocationResult,
  type DataLocationInfo,
  type DataLocationSelection
} from '../../src/models/dataLocation'
import type { UiStateService } from '../application/uiStateService'
import type { DataRootLocator } from '../storage/dataRootLocator'
import { DataRootMigrationService } from '../storage/dataRootMigrationService'
import type { SqliteStorage } from '../storage/sqlite/sqliteStorage'

export function registerDataLocationHandlers(
  locator: DataRootLocator,
  currentRoot: string,
  storage: SqliteStorage,
  uiState: UiStateService,
  authorizedSenders: () => Array<WebContents | null>
): void {
  const assertAuthorized = (sender: WebContents): void => {
    if (!authorizedSenders().some((candidate) => candidate === sender)) throw new Error('Unauthorized IPC sender')
  }
  const service = new DataRootMigrationService(locator, currentRoot, storage, () => uiState.flushRequired())

  ipcMain.handle(DATA_LOCATION_GET_CHANNEL, (event): DataLocationInfo => {
    assertAuthorized(event.sender)
    return {
      currentRoot,
      defaultRoot: locator.defaultRoot,
      isCustom: currentRoot.toLocaleLowerCase() !== locator.defaultRoot.toLocaleLowerCase(),
      configFile: locator.configFile
    }
  })

  ipcMain.handle(DATA_LOCATION_SELECT_CHANNEL, async (event): Promise<DataLocationSelection | null> => {
    assertAuthorized(event.sender)
    const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const options: Electron.OpenDialogOptions = {
      title: '选择 Project Spine 业务数据目录',
      defaultPath: currentRoot,
      properties: ['openDirectory', 'createDirectory']
    }
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return null
    const inspected = locator.inspectTarget(result.filePaths[0], currentRoot)
    return {
      ...inspected,
      message: inspected.kind === 'SAME'
        ? '所选目录就是当前业务数据目录。'
        : inspected.kind === 'EXISTING'
          ? '检测到有效的 Project Spine 数据，可确认后直接使用。'
          : '将把当前业务数据安全迁移到此目录。'
    }
  })

  ipcMain.handle(
    DATA_LOCATION_APPLY_CHANNEL,
    async (event, input: ApplyDataLocationInput): Promise<ApplyDataLocationResult> => {
      assertAuthorized(event.sender)
      if (!input?.confirmed || (input.mode !== 'MIGRATE' && input.mode !== 'USE_EXISTING')) {
        throw new Error('更改数据位置需要明确确认。')
      }
      if (input.mode === 'MIGRATE') {
        await service.migrate(input.targetPath)
      } else {
        await uiState.flushRequired()
        await storage.waitForBackgroundTasks()
        service.useExisting(input.targetPath)
        storage.beginDataMigration()
      }
      const result: ApplyDataLocationResult = {
        status: 'RESTARTING',
        activeRoot: input.targetPath,
        sourcePreserved: true
      }
      setTimeout(() => {
        app.relaunch()
        app.exit(0)
      }, 750)
      return result
    }
  )

  ipcMain.handle(DATA_LOCATION_OPEN_CHANNEL, async (event): Promise<void> => {
    assertAuthorized(event.sender)
    const error = await shell.openPath(currentRoot)
    if (error) throw new Error(`无法打开业务数据目录：${error}`)
  })
}

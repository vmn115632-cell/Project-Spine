import { dirname, join } from 'node:path'

import { app, BrowserWindow, dialog, ipcMain, screen } from 'electron'

import { FrameworkBuilderService } from './application/frameworkBuilderService'
import { MiniQuickActionService } from './application/miniQuickActionService'
import { NodeService } from './application/nodeService'
import { ProjectService } from './application/projectService'
import { registerFrameworkBuilderHandlers } from './ipc/frameworkBuilderHandlers'
import { registerMiniWindowHandlers } from './ipc/miniWindowHandlers'
import { registerProjectHandlers } from './ipc/projectHandlers'
import { registerUiStateHandlers } from './ipc/uiStateHandlers'
import { registerDataLocationHandlers } from './ipc/dataLocationHandlers'
import type { ProjectRepository } from './storage/projectRepository'
import { SqliteStorage } from './storage/sqlite/sqliteStorage'
import { resolveStoragePaths } from './storage/sqlite/storagePaths'
import { StorageRecoveryManager } from './storage/sqlite/storageRecoveryManager'
import { DataRootLocator, DataRootUnavailableError } from './storage/dataRootLocator'
import { MiniWindowManager, miniWindowPaths } from './window/miniWindowManager'
import { attachWindowDiagnostics, traceAppLifecycle } from './window/windowDiagnostics'
import {
  getPendingCloseTrace,
  recordProcessWindowControlStage
} from './window/windowControlDiagnostics'
import { UiStateService } from './application/uiStateService'
import { SqliteUiStateRepository } from './storage/sqliteUiStateRepository'
import { RUNTIME_HEALTH_CHANNEL, type RuntimeHealth } from '../src/models/runtime'
import { PROJECT_AGGREGATE_CHANGED_CHANNEL, type ProjectAggregateDTO } from '../src/models/node'
import { recoverVisibleWindowBounds } from '../src/utils/windowBounds'
import {
  STORAGE_RESTORE_CHANNEL,
  STORAGE_STARTUP_STATE_CHANNEL,
  type RestoreStorageInput,
  type RestoreStorageResult,
  type StorageStartupState
} from '../src/models/storageRecovery'

let mainWindow: BrowserWindow | null = null
let sqliteStorage: SqliteStorage | null = null
let storageRecoveryManager: StorageRecoveryManager | null = null
let uiStateService: UiStateService | null = null
let infrastructureRegistered = false
let gracefulQuitStarted = false
let requestedQuitSurface: 'MAIN' | 'MINI' | null = null
let dataRootLocator: DataRootLocator | null = null
let activeDataRoot: string | null = null
let mainSkipTaskbar = true
const PACKAGED_RENDERER_RETRY_DELAY_MS = 5_000
const WINDOW_REVEAL_FALLBACK_MS = 1_500
const DEVELOPMENT_RENDERER_RETRY_DELAY_MS = 500
const DEVELOPMENT_RENDERER_STALL_MS = 30_000
const DEVELOPMENT_RENDERER_MAX_ATTEMPTS = 4
if (!app.isPackaged && process.env.PROJECT_SPINE_DISABLE_GPU === '1') {
  app.disableHardwareAcceleration()
}
if (app.isPackaged) app.setName('Project Spine Preview')

const requestedProfile = app.commandLine.getSwitchValue('user-data-dir').trim()
if (requestedProfile) {
  app.setPath('userData', requestedProfile)
} else if (!app.isPackaged) {
  const isolatedProfile = process.env.PROJECT_SPINE_USER_DATA?.trim() ||
    join(process.cwd(), '.profiles', 'dev-user-data')
  app.setPath('userData', isolatedProfile)
}
const applicationIconPath = app.isPackaged
  ? join(process.resourcesPath, 'icons/project-spine.ico')
  : join(app.getAppPath(), 'resources/project-spine.ico')
function getWindowLifecycleContext(): import('./window/windowDiagnostics').WindowLifecycleContext {
  const state = uiStateService?.getState()
  return {
    activeSurface: state?.lastSurface ?? 'UNKNOWN',
    currentProjectId: miniWindowManager?.getBoundProjectId() ?? state?.lastOpenedProjectId ?? null,
    miniPinned: miniWindowManager?.getState().alwaysOnTop ?? state?.miniWindow.alwaysOnTop ?? false
  }
}

const miniWindowManager = new MiniWindowManager({
  developmentUrl: process.env.ELECTRON_RENDERER_URL,
  iconPath: applicationIconPath,
  getDiagnosticContext: getWindowLifecycleContext,
  ...miniWindowPaths(__dirname)
})

function registerInfrastructureIpc(projectRepository: ProjectRepository, uiState: UiStateService): void {
  if (infrastructureRegistered) return
  infrastructureRegistered = true
  const projectService = new ProjectService(
    projectRepository,
    () => sqliteStorage?.createProtectiveBackup() ?? Promise.reject(new Error('保护备份服务不可用。'))
  )
  const frameworkBuilderService = new FrameworkBuilderService(projectRepository)
  const nodeService = new NodeService(projectRepository)
  const miniQuickActionService = new MiniQuickActionService(frameworkBuilderService, nodeService)
  const publishAggregate = (aggregate: ProjectAggregateDTO): void => {
    miniWindowManager.publishProjectAggregate(aggregate)
    if (mainWindow !== null && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(PROJECT_AGGREGATE_CHANGED_CHANNEL, aggregate)
    }
  }

  ipcMain.handle(RUNTIME_HEALTH_CHANNEL, (event): RuntimeHealth => {
    if (mainWindow === null || event.sender !== mainWindow.webContents) {
      throw new Error('Unauthorized IPC sender')
    }

    return {
      status: 'ready',
      platform: process.platform,
      versions: {
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node
      }
    }
  })

  registerProjectHandlers(projectService, () => mainWindow?.webContents ?? null, (result) => {
    const fallbackId = result.projects.find((project) => project.status === 'ACTIVE')?.id ?? null
    uiState.removeProject(result.deletedProjectId, fallbackId)
    if (miniWindowManager.getBoundProjectId() === result.deletedProjectId) {
      miniWindowManager.bindProject(fallbackId)
    }
  }, publishAggregate)
  registerFrameworkBuilderHandlers(
    frameworkBuilderService,
    nodeService,
    () => mainWindow?.webContents ?? null,
    publishAggregate
  )
  registerMiniWindowHandlers(
    miniWindowManager,
    projectService,
    frameworkBuilderService,
    miniQuickActionService,
    () => mainWindow?.webContents ?? null,
    showMainWindow,
    isMainWindowVisible,
    hideMainWindow,
    () => traceAppLifecycle('main_to_mini', mainWindow, mainDiagnosticOptions()),
    () => traceAppLifecycle('mini_to_main', mainWindow, mainDiagnosticOptions()),
    () => {
      requestedQuitSurface = 'MINI'
      app.quit()
    },
    publishAggregate,
    uiState
  )
  registerUiStateHandlers(
    uiState,
    () => mainWindow?.webContents ?? null,
    () => miniWindowManager.getWebContents()
  )
  if (dataRootLocator && activeDataRoot && sqliteStorage) {
    registerDataLocationHandlers(
      dataRootLocator,
      activeDataRoot,
      sqliteStorage,
      uiState,
      () => [mainWindow?.webContents ?? null, miniWindowManager.getWebContents()]
    )
  }
}

async function activateRuntime(
  storage: SqliteStorage,
  projectRepository: ProjectRepository
): Promise<import('../src/models/uiState').WorkspaceUiStateV1> {
  sqliteStorage = storage
  const service = new UiStateService(new SqliteUiStateRepository(storage), projectRepository)
  const state = await service.initialize()
  uiStateService = service
  miniWindowManager.configure(state.miniWindow, (windowState) => service.updateMiniWindow(windowState))
  registerInfrastructureIpc(projectRepository, service)
  return state
}

function registerStorageRecoveryIpc(manager: StorageRecoveryManager): void {
  ipcMain.handle(STORAGE_STARTUP_STATE_CHANNEL, (event): StorageStartupState => {
    assertMainSender(event.sender)
    return manager.getState()
  })
  ipcMain.handle(
    STORAGE_RESTORE_CHANNEL,
    async (event, input: RestoreStorageInput): Promise<RestoreStorageResult> => {
      assertMainSender(event.sender)
      if (!input || typeof input.candidateId !== 'string' || typeof input.confirmed !== 'boolean') {
        throw new Error('恢复请求无效。')
      }
      const runtime = await manager.restore(input.candidateId, input.confirmed)
      await activateRuntime(runtime.storage, runtime.repository)
      return { status: 'RESTORED', message: '数据已恢复。' }
    }
  )
}

function assertMainSender(sender: Electron.WebContents): void {
  if (mainWindow === null || sender !== mainWindow.webContents) {
    throw new Error('Unauthorized IPC sender')
  }
}

function createMainWindow(showWhenReady = true): BrowserWindow {
  const window = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 840,
    minHeight: 560,
    show: false,
    skipTaskbar: !showWhenReady,
    backgroundColor: '#f6f7fb',
    title: 'Project Spine',
    icon: applicationIconPath,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainSkipTaskbar = !showWhenReady
  attachWindowDiagnostics(window, mainDiagnosticOptions())

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.on('close', (event) => {
    if (!gracefulQuitStarted) {
      event.preventDefault()
      requestedQuitSurface = 'MAIN'
      app.quit()
    }
  })
  let revealTimer: ReturnType<typeof setTimeout> | null = null
  if (showWhenReady) {
    const reveal = (): void => {
      if (window.isDestroyed()) return
      if (revealTimer) clearTimeout(revealTimer)
      revealTimer = null
      revealMainWindow(window)
    }
    window.once('ready-to-show', reveal)
    revealTimer = setTimeout(reveal, WINDOW_REVEAL_FALLBACK_MS)
  }
  window.on('closed', () => {
    if (revealTimer) clearTimeout(revealTimer)
    if (mainWindow === window) {
      mainWindow = null
    }
  })

  const developmentUrl = process.env.ELECTRON_RENDERER_URL

  if (!app.isPackaged && developmentUrl) {
    loadDevelopmentRenderer(window, developmentUrl)
  } else {
    const rendererEntryPath = join(__dirname, '../renderer/index.html')
    let rendererLoaded = false
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    const loadPackagedRenderer = (): void => {
      void window.loadFile(rendererEntryPath).catch(() => undefined)
    }
    window.webContents.once('did-finish-load', () => {
      rendererLoaded = true
      if (retryTimer !== null) clearTimeout(retryTimer)
    })
    retryTimer = setTimeout(() => {
      if (!rendererLoaded && !window.isDestroyed()) loadPackagedRenderer()
    }, PACKAGED_RENDERER_RETRY_DELAY_MS)
    loadPackagedRenderer()
  }

  return window
}

function loadDevelopmentRenderer(window: BrowserWindow, url: string): void {
  let loaded = false
  let attempts = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  const scheduleRetry = (attempt: number, delay: number): void => {
    if (loaded || window.isDestroyed() || attempt !== attempts || attempts >= DEVELOPMENT_RENDERER_MAX_ATTEMPTS) return
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = setTimeout(load, delay)
  }
  const load = (): void => {
    if (loaded || window.isDestroyed()) return
    attempts += 1
    const attempt = attempts
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = setTimeout(() => {
      if (attempt === attempts && !loaded) load()
    }, DEVELOPMENT_RENDERER_STALL_MS)
    void window.loadURL(url).catch((error: unknown) => {
      if (attempt !== attempts || loaded) return
      console.warn(`Main development renderer load attempt ${attempt} failed.`, error)
      scheduleRetry(attempt, DEVELOPMENT_RENDERER_RETRY_DELAY_MS)
    })
  }
  window.webContents.on('did-finish-load', () => {
    loaded = true
    if (retryTimer) clearTimeout(retryTimer)
  })
  window.on('closed', () => {
    if (retryTimer) clearTimeout(retryTimer)
  })
  load()
}

function showMainWindow(): void {
  if (mainWindow === null || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow()
    return
  }
  revealMainWindow(mainWindow)
}

function hideMainWindow(): void {
  if (mainWindow !== null && !mainWindow.isDestroyed()) {
    mainSkipTaskbar = true
    mainWindow.setSkipTaskbar(true)
    mainWindow.hide()
  }
}

function isMainWindowVisible(): boolean {
  return mainWindow !== null && !mainWindow.isDestroyed() && mainWindow.isVisible()
}

function revealMainWindow(window: BrowserWindow): void {
  ensureWindowBoundsVisible(window)
  mainSkipTaskbar = false
  window.setSkipTaskbar(false)
  if (window.isMinimized()) window.restore()
  if (!window.isVisible()) window.show()
  window.focus()
  window.moveTop()
}

function ensureWindowBoundsVisible(window: BrowserWindow): void {
  const current = window.getBounds()
  const primary = screen.getPrimaryDisplay()
  const displays = [
    primary,
    ...screen.getAllDisplays().filter((display) => display.id !== primary.id)
  ].map((display) => display.workArea)
  const recovered = recoverVisibleWindowBounds(current, displays)
  if (recovered && (
    recovered.x !== current.x || recovered.y !== current.y ||
    recovered.width !== current.width || recovered.height !== current.height
  )) window.setBounds(recovered, false)
}

function mainDiagnosticOptions(): Parameters<typeof attachWindowDiagnostics>[1] {
  return {
    label: 'MAIN',
    getContext: getWindowLifecycleContext,
    getSkipTaskbar: () => mainSkipTaskbar
  }
}

async function ensureActiveWindowVisible(): Promise<void> {
  const state = uiStateService?.getState()
  const desiredSurface = state?.lastSurface ?? (miniWindowManager.exists() ? 'MINI' : 'MAIN')
  if (desiredSurface === 'MINI') {
    try {
      await miniWindowManager.open(
        miniWindowManager.getBoundProjectId() ?? state?.lastOpenedProjectId ?? null
      )
      hideMainWindow()
      uiStateService?.updateApp({ lastSurface: 'MINI' })
      return
    } catch (error) {
      console.warn('Mini window activation failed; restoring Main instead.', error)
    }
  }
  showMainWindow()
  if (miniWindowManager.isVisible()) miniWindowManager.hide()
  uiStateService?.updateApp({ lastSurface: 'MAIN' })
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    traceAppLifecycle('second_instance', null, mainDiagnosticOptions())
    void ensureActiveWindowVisible()
  })

  app.whenReady().then(async () => {
    traceAppLifecycle('app_ready', null, mainDiagnosticOptions())
    app.setAppUserModelId('com.vmn.projectspine.preview')
    const defaultRoot = app.getPath('userData')
    dataRootLocator = new DataRootLocator(defaultRoot, dirname(process.execPath), app.getAppPath())
    activeDataRoot = dataRootLocator.resolveActiveRoot()
    storageRecoveryManager = new StorageRecoveryManager(resolveStoragePaths(activeDataRoot))
    const runtime = await storageRecoveryManager.initialize()
    let restoredState: import('../src/models/uiState').WorkspaceUiStateV1 | null = null
    if (runtime !== null) {
      restoredState = await activateRuntime(runtime.storage, runtime.repository)
    }
    registerStorageRecoveryIpc(storageRecoveryManager)
    if (runtime !== null) {
      const activeProjects = (await runtime.repository.list())
        .filter((project) => project.status === 'ACTIVE')
        .sort((left, right) => right.updatedAt - left.updatedAt)
      const restoredMiniProjectId = activeProjects.some(
        (project) => project.id === restoredState?.lastOpenedProjectId
      )
        ? restoredState?.lastOpenedProjectId ?? null
        : activeProjects[0]?.id ?? null
      mainWindow = createMainWindow(false)
      try {
        await miniWindowManager.open(restoredMiniProjectId)
        uiStateService?.updateApp({ lastSurface: 'MINI', lastOpenedProjectId: restoredMiniProjectId })
      } catch {
        uiStateService?.updateApp({ lastSurface: 'MAIN', lastOpenedProjectId: restoredMiniProjectId })
        showMainWindow()
      }
    } else {
      mainWindow = createMainWindow(true)
    }

    app.on('activate', () => {
      traceAppLifecycle('app_activate', null, mainDiagnosticOptions())
      void ensureActiveWindowVisible()
    })
  }).catch((error: unknown) => {
    const errorCode =
      typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'UNKNOWN'
    console.error(`Project Spine storage initialization failed (${errorCode}).`)
    console.error('Project Spine could not initialize the protected storage flow.')
    if (error instanceof DataRootUnavailableError) {
      dialog.showErrorBox('业务数据目录不可访问', `${error.message}\n\n请重新连接该磁盘或恢复原目录后再启动。`)
    }
    app.quit()
  })

  app.on('before-quit', (event) => {
    if (sqliteStorage === null) {
      storageRecoveryManager?.close()
      return
    }

    if (gracefulQuitStarted) {
      event.preventDefault()
      return
    }

    event.preventDefault()
    gracefulQuitStarted = true
    const storage = sqliteStorage
    const activeSurface = requestedQuitSurface ?? (miniWindowManager.isVisible() ? 'MINI' : 'MAIN')
    const closeTrace = getPendingCloseTrace()
    recordProcessWindowControlStage('CLOSE', 'before_quit', closeTrace)
    void Promise.resolve()
      .then(() => {
        uiStateService?.cancelPendingSaveForShutdown()
        recordProcessWindowControlStage('CLOSE', 'ui_state_flush_done', closeTrace, {
          policy: 'noncritical_pending_ui_state_cancelled',
          activeSurface
        })
        return storage.waitForDomainWrites()
      })
      .then(() => {
        recordProcessWindowControlStage('CLOSE', 'domain_writes_done', closeTrace)
        recordProcessWindowControlStage('CLOSE', 'backup_done', closeTrace, {
          policy: 'automatic_backup_not_bound_to_close'
        })
        return storage.closeForApplicationShutdown()
      })
      .catch((error: unknown) => {
        console.error('Project Spine graceful shutdown encountered a save failure.', error)
        dialog.showErrorBox('未能完整保存工作现场', '部分窗口位置或浏览状态未能保存。项目内容不受影响。')
      })
      .finally(() => {
        storageRecoveryManager?.close()
        sqliteStorage = null
        recordProcessWindowControlStage('CLOSE', 'will_quit', closeTrace, {
          policy: 'domain_safe_immediate_process_exit'
        })
        app.quit()
      })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}

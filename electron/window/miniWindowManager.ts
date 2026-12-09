import { join } from 'node:path'

import { app, BrowserWindow, screen, type WebContents } from 'electron'

import {
  MINI_PROJECT_AGGREGATE_CHANGED_CHANNEL,
  MINI_WINDOW_SIZE_PRESETS,
  type MiniWindowControlTrace,
  type MiniWindowSizePreset,
  type MiniWindowState
} from '../../src/models/miniWindow'
import type { ProjectAggregateDTO } from '../../src/models/node'
import type { MiniWindowUiState, WindowBoundsState } from '../../src/models/uiState'
import { recoverVisibleWindowBounds } from '../../src/utils/windowBounds'
import {
  attachWindowDiagnostics,
  type WindowLifecycleContext
} from './windowDiagnostics'
import {
  recordWindowControlStage,
  setPendingCloseTrace
} from './windowControlDiagnostics'

interface MiniWindowManagerOptions {
  developmentUrl: string | undefined
  preloadPath: string
  htmlPath: string
  iconPath: string
  getDiagnosticContext: () => WindowLifecycleContext
}

const DEFAULT_SIZE_PRESET: MiniWindowSizePreset = 'COMFORTABLE'
const PACKAGED_MINI_RETRY_DELAY_MS = 500
const PACKAGED_MINI_LOAD_TIMEOUT_MS = 120_000
const PACKAGED_MINI_MAX_ATTEMPTS = 3
const WINDOW_REVEAL_FALLBACK_MS = 1_500
const DEVELOPMENT_RENDERER_RETRY_DELAY_MS = 500
const DEVELOPMENT_RENDERER_STALL_MS = 30_000
const DEVELOPMENT_RENDERER_MAX_ATTEMPTS = 4

export class MiniWindowManager {
  private miniWindow: BrowserWindow | null = null
  private alwaysOnTop = false
  private sizePreset: MiniWindowSizePreset = DEFAULT_SIZE_PRESET
  private boundProjectId: string | null = null
  private restoredBounds: WindowBoundsState | null = null
  private persistWindowState: ((state: MiniWindowUiState) => void) | null = null
  private boundsTimer: ReturnType<typeof setTimeout> | null = null
  private skipTaskbar = false
  private pendingMinimizeTrace: MiniWindowControlTrace | null = null
  private pendingPinTrace: MiniWindowControlTrace | null = null
  private pendingCloseTrace: MiniWindowControlTrace | null = null

  constructor(private readonly options: MiniWindowManagerOptions) {}

  configure(state: MiniWindowUiState, onChange: (state: MiniWindowUiState) => void): void {
    this.sizePreset = state.sizePreset
    this.alwaysOnTop = state.alwaysOnTop
    const displays = this.displayWorkAreas()
    this.restoredBounds = state.bounds
      ? recoverVisibleWindowBounds(state.bounds, displays)
      : null
    this.persistWindowState = onChange
  }

  async open(projectId: string | null): Promise<MiniWindowState> {
    if (this.miniWindow === null || this.miniWindow.isDestroyed()) {
      this.boundProjectId = projectId
      this.miniWindow = this.createWindow()
      await this.waitUntilVisible(this.miniWindow)
    } else {
      const projectChanged = this.boundProjectId !== projectId
      this.boundProjectId = projectId
      if (projectChanged) this.miniWindow.webContents.reload()
      this.activateWindow(this.miniWindow)
    }

    return this.getState()
  }

  bindProject(projectId: string | null): MiniWindowState {
    this.requireWindow()
    this.boundProjectId = projectId
    return this.getState()
  }

  minimize(trace?: MiniWindowControlTrace): MiniWindowState {
    const window = this.requireWindow()
    if (trace) {
      this.pendingMinimizeTrace = trace
      recordWindowControlStage(trace, 'browser_window_api_called')
    }
    window.minimize()
    if (trace) recordWindowControlStage(trace, 'browser_window_api_returned')
    return this.getState()
  }

  beginApplicationClose(trace?: MiniWindowControlTrace): void {
    const window = this.requireWindow()
    this.captureWindowState()
    if (trace) {
      this.pendingCloseTrace = trace
      setPendingCloseTrace(trace)
      recordWindowControlStage(trace, 'browser_window_api_called', Date.now(), { api: 'hide' })
    }
    this.skipTaskbar = true
    window.setSkipTaskbar(true)
    window.hide()
    if (trace) recordWindowControlStage(trace, 'browser_window_api_returned', Date.now(), { api: 'hide' })
  }

  close(): void {
    if (this.miniWindow !== null && !this.miniWindow.isDestroyed()) {
      this.captureWindowState()
      this.miniWindow.close()
    }
  }

  hide(): void {
    if (this.miniWindow !== null && !this.miniWindow.isDestroyed()) {
      this.skipTaskbar = true
      this.miniWindow.setSkipTaskbar(true)
      this.miniWindow.hide()
    }
  }

  exists(): boolean {
    return this.miniWindow !== null && !this.miniWindow.isDestroyed()
  }

  isMinimized(): boolean {
    return this.exists() && this.miniWindow!.isMinimized()
  }

  getWebContents(): WebContents | null {
    if (this.miniWindow === null || this.miniWindow.isDestroyed()) return null
    return this.miniWindow.webContents
  }

  isVisible(): boolean {
    return this.miniWindow !== null && !this.miniWindow.isDestroyed() && this.miniWindow.isVisible()
  }

  getBoundProjectId(): string | null {
    return this.boundProjectId
  }

  publishProjectAggregate(aggregate: ProjectAggregateDTO): void {
    const webContents = this.getWebContents()
    if (webContents === null || webContents.isDestroyed()) return
    webContents.send(MINI_PROJECT_AGGREGATE_CHANGED_CHANNEL, aggregate)
  }

  getState(): MiniWindowState {
    const isOpen = this.miniWindow !== null && !this.miniWindow.isDestroyed()
    const [width, height] = isOpen
      ? this.miniWindow!.getContentSize()
      : [
          MINI_WINDOW_SIZE_PRESETS[this.sizePreset].width,
          MINI_WINDOW_SIZE_PRESETS[this.sizePreset].height
        ]

    return {
      isOpen,
      isMinimized: isOpen ? this.miniWindow!.isMinimized() : false,
      projectId: this.boundProjectId,
      alwaysOnTop: this.alwaysOnTop,
      sizePreset: this.sizePreset,
      contentSize: { width, height },
      bounds: isOpen ? this.miniWindow!.getBounds() : this.restoredBounds
    }
  }

  setAlwaysOnTop(value: boolean, trace?: MiniWindowControlTrace): MiniWindowState {
    const window = this.requireWindow()
    this.alwaysOnTop = value
    if (trace) {
      this.pendingPinTrace = trace
      recordWindowControlStage(trace, 'browser_window_api_called', Date.now(), { value })
    }
    window.setAlwaysOnTop(value)
    if (value) window.moveTop()
    if (trace) recordWindowControlStage(trace, 'browser_window_api_returned', Date.now(), { value })
    this.captureWindowState()
    return this.getState()
  }

  setSize(preset: MiniWindowSizePreset): MiniWindowState {
    const window = this.requireWindow()
    const currentBounds = window.getBounds()
    const target = MINI_WINDOW_SIZE_PRESETS[preset]

    this.sizePreset = preset
    window.setContentSize(target.width, target.height, true)

    const resizedBounds = window.getBounds()
    const display = screen.getDisplayMatching(currentBounds)
    const centeredX = currentBounds.x + Math.round((currentBounds.width - resizedBounds.width) / 2)
    const centeredY = currentBounds.y + Math.round((currentBounds.height - resizedBounds.height) / 2)
    const maxX = display.workArea.x + display.workArea.width - resizedBounds.width
    const maxY = display.workArea.y + display.workArea.height - resizedBounds.height

    window.setPosition(
      Math.min(Math.max(centeredX, display.workArea.x), maxX),
      Math.min(Math.max(centeredY, display.workArea.y), maxY),
      true
    )
    this.captureWindowState()
    return this.getState()
  }

  captureWindowState(): void {
    const window = this.miniWindow
    if (!window || window.isDestroyed()) return
    this.persistWindowState?.({
      sizePreset: this.sizePreset,
      alwaysOnTop: this.alwaysOnTop,
      bounds: window.getBounds()
    })
  }

  private requireWindow(): BrowserWindow {
    if (this.miniWindow === null || this.miniWindow.isDestroyed()) {
      throw new Error('迷你窗口尚未打开。')
    }
    return this.miniWindow
  }

  private createWindow(): BrowserWindow {
    const initialSize = MINI_WINDOW_SIZE_PRESETS[this.sizePreset]
    const safeBounds = this.restoredBounds
    const window = new BrowserWindow({
      width: initialSize.width,
      height: initialSize.height,
      minWidth: 320,
      minHeight: 360,
      maxWidth: 640,
      maxHeight: 800,
      useContentSize: true,
      show: false,
      resizable: true,
      maximizable: false,
      fullscreenable: false,
      frame: false,
      alwaysOnTop: this.alwaysOnTop,
      skipTaskbar: false,
      focusable: true,
      backgroundColor: '#f7f8fc',
      title: 'Project Spine · 项目脉络',
      icon: this.options.iconPath,
      webPreferences: {
        preload: this.options.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    this.skipTaskbar = false
    attachWindowDiagnostics(window, {
      label: 'MINI',
      getContext: this.options.getDiagnosticContext,
      getSkipTaskbar: () => this.skipTaskbar
    })

    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    const scheduleBoundsCapture = (): void => {
      if (this.boundsTimer) clearTimeout(this.boundsTimer)
      this.boundsTimer = setTimeout(() => {
        this.boundsTimer = null
        this.captureWindowState()
      }, 400)
    }
    window.on('move', scheduleBoundsCapture)
    window.on('resize', scheduleBoundsCapture)
    window.on('minimize', () => {
      if (!this.pendingMinimizeTrace) return
      recordWindowControlStage(this.pendingMinimizeTrace, 'minimize_event')
      this.pendingMinimizeTrace = null
    })
    window.on('always-on-top-changed', (_event, isAlwaysOnTop) => {
      if (!this.pendingPinTrace) return
      recordWindowControlStage(this.pendingPinTrace, 'always_on_top_changed', Date.now(), { isAlwaysOnTop })
      this.pendingPinTrace = null
    })
    window.on('hide', () => {
      if (!this.pendingCloseTrace) return
      recordWindowControlStage(this.pendingCloseTrace, 'hide_event')
    })
    let revealTimer: ReturnType<typeof setTimeout> | null = null
    const showLoadedWindow = (): void => {
      if (window.isDestroyed()) return
      if (revealTimer) clearTimeout(revealTimer)
      revealTimer = null
      if (safeBounds) window.setBounds(safeBounds, false)
      this.activateWindow(window)
    }
    window.once('ready-to-show', showLoadedWindow)
    revealTimer = setTimeout(showLoadedWindow, WINDOW_REVEAL_FALLBACK_MS)
    window.on('restore', () => {
      if (window.isDestroyed()) return
      window.setAlwaysOnTop(this.alwaysOnTop)
      this.skipTaskbar = false
      window.setSkipTaskbar(false)
      window.show()
      window.focus()
      window.moveTop()
    })
    window.on('closed', () => {
      if (this.pendingCloseTrace) {
        recordWindowControlStage(this.pendingCloseTrace, 'closed_event')
        this.pendingCloseTrace = null
      }
      if (this.miniWindow === window) {
        if (this.boundsTimer) clearTimeout(this.boundsTimer)
        if (revealTimer) clearTimeout(revealTimer)
        this.boundsTimer = null
        this.miniWindow = null
        this.boundProjectId = null
      }
    })
    if (!app.isPackaged && this.options.developmentUrl) {
      const baseUrl = this.options.developmentUrl.endsWith('/')
        ? this.options.developmentUrl
        : `${this.options.developmentUrl}/`
      const miniUrl = new URL('mini.html', baseUrl).toString()
      let loaded = false
      let attempts = 0
      let retryTimer: ReturnType<typeof setTimeout> | null = null
      const scheduleRetry = (attempt: number, delay: number): void => {
        if (loaded || window.isDestroyed() || attempt !== attempts || attempts >= DEVELOPMENT_RENDERER_MAX_ATTEMPTS) return
        if (retryTimer) clearTimeout(retryTimer)
        retryTimer = setTimeout(loadDevelopmentRenderer, delay)
      }
      const loadDevelopmentRenderer = (): void => {
        if (loaded || window.isDestroyed()) return
        attempts += 1
        const attempt = attempts
        if (retryTimer) clearTimeout(retryTimer)
        retryTimer = setTimeout(() => {
          if (attempt === attempts && !loaded) loadDevelopmentRenderer()
        }, DEVELOPMENT_RENDERER_STALL_MS)
        void window.loadURL(miniUrl).catch((error: unknown) => {
          if (attempt !== attempts || loaded) return
          console.warn(`Mini development renderer load attempt ${attempt} failed.`, error)
          scheduleRetry(attempt, DEVELOPMENT_RENDERER_RETRY_DELAY_MS)
        })
      }
      window.webContents.on('did-finish-load', () => {
        if (!window.webContents.getURL().includes('mini.html')) return
        loaded = true
        if (retryTimer) clearTimeout(retryTimer)
        showLoadedWindow()
      })
      window.on('closed', () => {
        if (retryTimer) clearTimeout(retryTimer)
      })
      loadDevelopmentRenderer()
    } else {
      let loaded = false
      let attempts = 0
      let retryTimer: ReturnType<typeof setTimeout> | null = null
      let watchdogTimer: ReturnType<typeof setTimeout> | null = null
      const loadMiniRenderer = async (): Promise<void> => {
        attempts += 1
        try {
          await window.loadFile(this.options.htmlPath)
        } catch {
          // The packaged renderer can be briefly unavailable while a cold ASAR is
          // being scanned. Retries are serialized so an old rejection cannot close
          // a newer in-flight load.
        }
        if (loaded || window.isDestroyed()) return
        if (attempts < PACKAGED_MINI_MAX_ATTEMPTS) {
          retryTimer = setTimeout(() => {
            retryTimer = null
            void loadMiniRenderer()
          }, PACKAGED_MINI_RETRY_DELAY_MS)
        } else {
          window.close()
        }
      }
      window.webContents.on('did-finish-load', () => {
        if (!window.webContents.getURL().includes('mini.html')) return
        loaded = true
        if (retryTimer) clearTimeout(retryTimer)
        if (watchdogTimer) clearTimeout(watchdogTimer)
        if (!window.isVisible()) showLoadedWindow()
      })
      watchdogTimer = setTimeout(() => {
        if (!loaded && !window.isDestroyed()) {
          window.close()
        }
      }, PACKAGED_MINI_LOAD_TIMEOUT_MS)
      void loadMiniRenderer()
    }

    return window
  }

  private activateWindow(window: BrowserWindow): void {
    this.ensureWindowBoundsVisible(window)
    this.skipTaskbar = false
    window.setSkipTaskbar(false)
    window.setAlwaysOnTop(this.alwaysOnTop)
    if (window.isMinimized()) window.restore()
    if (!window.isVisible()) window.show()
    window.focus()
    window.moveTop()
  }

  private ensureWindowBoundsVisible(window: BrowserWindow): void {
    const current = window.getBounds()
    const displays = this.displayWorkAreas()
    const recovered = recoverVisibleWindowBounds(current, displays)
    if (recovered && (
      recovered.x !== current.x || recovered.y !== current.y ||
      recovered.width !== current.width || recovered.height !== current.height
    )) window.setBounds(recovered, false)
  }

  private displayWorkAreas(): WindowBoundsState[] {
    const primary = screen.getPrimaryDisplay()
    const others = screen.getAllDisplays().filter((display) => display.id !== primary.id)
    return [primary, ...others].map((display) => display.workArea)
  }

  private waitUntilVisible(window: BrowserWindow): Promise<void> {
    if (window.isVisible()) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const handleShown = (): void => {
        cleanup()
        resolve()
      }
      const handleClosed = (): void => {
        cleanup()
        reject(new Error('迷你窗口在显示前已关闭。'))
      }
      const cleanup = (): void => {
        window.removeListener('show', handleShown)
        window.removeListener('closed', handleClosed)
      }
      window.once('show', handleShown)
      window.once('closed', handleClosed)
    })
  }
}

export function miniWindowPaths(dirname: string): Pick<MiniWindowManagerOptions, 'preloadPath' | 'htmlPath'> {
  return {
    preloadPath: join(dirname, '../preload/miniPreload.js'),
    htmlPath: join(dirname, '../renderer/mini.html')
  }
}

import { app, BrowserWindow, screen } from 'electron'

export interface WindowLifecycleContext {
  activeSurface: 'MAIN' | 'MINI' | 'UNKNOWN'
  currentProjectId: string | null
  miniPinned: boolean
}

interface WindowDiagnosticOptions {
  label: 'MAIN' | 'MINI'
  getContext: () => WindowLifecycleContext
  getSkipTaskbar: () => boolean
}

export function attachWindowDiagnostics(
  window: BrowserWindow,
  options: WindowDiagnosticOptions
): void {
  if (!isWindowTraceEnabled()) return
  traceWindowLifecycle(`${options.label.toLowerCase()}_created`, window, options)
  window.on('show', () => traceWindowLifecycle('show', window, options))
  window.on('hide', () => traceWindowLifecycle('hide', window, options))
  window.on('focus', () => traceWindowLifecycle('focus', window, options))
  window.on('blur', () => traceWindowLifecycle('blur', window, options))
  window.on('minimize', () => traceWindowLifecycle('minimize', window, options))
  window.on('restore', () => traceWindowLifecycle('restore', window, options))
  window.on('close', () => traceWindowLifecycle('close', window, options))
  window.on('closed', () => traceWindowLifecycle('closed', window, options))
  window.on('ready-to-show', () => traceWindowLifecycle('ready-to-show', window, options))
  window.webContents.on('did-finish-load', () => {
    traceWindowLifecycle('did-finish-load', window, options)
  })
}

export function traceAppLifecycle(
  event: 'app_ready' | 'app_activate' | 'second_instance' | 'main_to_mini' | 'mini_to_main',
  window: BrowserWindow | null,
  options: WindowDiagnosticOptions
): void {
  if (!isWindowTraceEnabled()) return
  traceWindowLifecycle(event, window, options)
}

function traceWindowLifecycle(
  event: string,
  window: BrowserWindow | null,
  options: WindowDiagnosticOptions
): void {
  const exists = window !== null
  const isDestroyed = exists ? window.isDestroyed() : false
  const usable = exists && !isDestroyed
  const bounds = usable ? safeRead(() => window.getBounds(), null) : null
  const displayId = bounds
    ? safeRead(() => screen.getDisplayMatching(bounds).id, null)
    : null
  console.debug('[window-lifecycle]', JSON.stringify({
    event,
    window: options.label,
    exists,
    isDestroyed,
    isVisible: usable ? safeRead(() => window.isVisible(), false) : false,
    isFocused: usable ? safeRead(() => window.isFocused(), false) : false,
    isMinimized: usable ? safeRead(() => window.isMinimized(), false) : false,
    isAlwaysOnTop: usable ? safeRead(() => window.isAlwaysOnTop(), false) : false,
    bounds,
    displayId,
    skipTaskbar: options.getSkipTaskbar(),
    focusable: usable ? safeRead(() => window.isFocusable(), false) : false,
    ...options.getContext()
  }))
}

function safeRead<T>(read: () => T, fallback: T): T {
  try {
    return read()
  } catch {
    return fallback
  }
}

function isWindowTraceEnabled(): boolean {
  return !app.isPackaged && process.env.PROJECT_SPINE_WINDOW_TRACE === '1'
}

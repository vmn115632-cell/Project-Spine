import { ipcMain, type WebContents } from 'electron'

import {
  MINI_WINDOW_CLOSE_CHANNEL,
  MINI_WINDOW_GET_STATE_CHANNEL,
  MINI_WINDOW_OPEN_MAIN_CHANNEL,
  MINI_WINDOW_OPEN_CHANNEL,
  MINI_WINDOW_MINIMIZE_CHANNEL,
  MINI_WINDOW_SET_ALWAYS_ON_TOP_CHANNEL,
  MINI_WINDOW_SET_SIZE_CHANNEL,
  MAIN_NODE_NAVIGATION_CHANNEL,
  MINI_NODE_QUICK_ACTION_CHANNEL,
  MINI_PROJECT_AGGREGATE_CHANNEL,
  MINI_PROJECT_LIST_CHANNEL,
  MINI_PROJECT_SWITCH_CHANNEL,
  isMiniWindowControlTrace,
  isMiniWindowSizePreset,
  type MainNodeNavigationRequest,
  type MiniQuickActionCommand,
  type MiniWindowControlTrace,
  type MiniWindowState
} from '../../src/models/miniWindow'
import type { NodeCommandResult, ProjectAggregateDTO } from '../../src/models/node'
import type { FrameworkBuilderService } from '../application/frameworkBuilderService'
import type { MiniQuickActionService } from '../application/miniQuickActionService'
import type { ProjectService } from '../application/projectService'
import type { MiniWindowManager } from '../window/miniWindowManager'
import type { UiStateService } from '../application/uiStateService'
import { switchVisibleSurface } from '../window/surfaceTransition'
import { recordRendererStages, recordWindowControlStage } from '../window/windowControlDiagnostics'

function assertSender(actual: WebContents, expected: WebContents | null): void {
  if (expected === null || actual !== expected) {
    throw new Error('Unauthorized IPC sender')
  }
}

export function registerMiniWindowHandlers(
  manager: MiniWindowManager,
  projectService: ProjectService,
  frameworkBuilderService: FrameworkBuilderService,
  miniQuickActionService: MiniQuickActionService,
  getMainWebContents: () => WebContents | null,
  showMainWindow: () => void,
  isMainWindowVisible: () => boolean,
  hideMainWindow: () => void,
  traceMainToMini: () => void,
  traceMiniToMain: () => void,
  requestApplicationQuit: () => void,
  publishAggregate: (aggregate: ProjectAggregateDTO) => void,
  uiState: UiStateService
): void {
  let closing = false
  const assertAcceptingActions = (): void => {
    if (closing) throw new Error('应用正在关闭。')
  }
  const readTrace = (value: unknown, action: MiniWindowControlTrace['action']): MiniWindowControlTrace | undefined => {
    if (value === undefined) return undefined
    if (!isMiniWindowControlTrace(value) || value.action !== action) throw new Error('窗口控制诊断上下文无效。')
    recordRendererStages(value)
    recordWindowControlStage(value, 'main_handler_received')
    return value
  }
  ipcMain.handle(MINI_WINDOW_OPEN_CHANNEL, async (event, projectId: unknown): Promise<MiniWindowState> => {
    assertSender(event.sender, getMainWebContents())
    if (typeof projectId !== 'string' || projectId.trim().length === 0) {
      throw new Error('迷你窗口项目标识无效。')
    }
    const aggregate = await frameworkBuilderService.getProjectAggregate(projectId)
    if (aggregate.project.status !== 'ACTIVE') {
      throw new Error('只有进行中的项目可以进入 Mini Mode。')
    }
    traceMainToMini()
    const result = await switchVisibleSurface(
      () => manager.open(aggregate.project.id),
      () => manager.isVisible(),
      hideMainWindow,
      isMainWindowVisible
    )
    uiState.updateApp({ lastSurface: 'MINI', lastOpenedProjectId: aggregate.project.id })
    return result
  })

  ipcMain.handle(MINI_WINDOW_GET_STATE_CHANNEL, (event): MiniWindowState => {
    assertSender(event.sender, manager.getWebContents())
    return manager.getState()
  })

  ipcMain.handle(MINI_WINDOW_OPEN_MAIN_CHANNEL, async (event, nodeId?: unknown): Promise<void> => {
    assertSender(event.sender, manager.getWebContents())
    let navigation: MainNodeNavigationRequest | null = null
    if (nodeId !== undefined) {
      if (typeof nodeId !== 'string' || nodeId.trim().length === 0) {
        throw new Error('主界面定位节点无效。')
      }
      const projectId = manager.getBoundProjectId()
      if (!projectId) throw new Error('迷你窗口尚未绑定项目。')
      const aggregate = await frameworkBuilderService.getProjectAggregate(projectId)
      if (!aggregate.nodes.some((node) => node.id === nodeId)) {
        throw new Error('要定位的节点不存在或已被删除。')
      }
      navigation = { projectId, nodeId }
    }
    traceMiniToMain()
    await switchVisibleSurface(
      () => {
        showMainWindow()
        if (navigation) {
          getMainWebContents()?.send(MAIN_NODE_NAVIGATION_CHANNEL, navigation)
        }
      },
      isMainWindowVisible,
      () => manager.hide(),
      () => manager.isVisible()
    )
    uiState.updateApp({ lastSurface: 'MAIN' })
  })

  ipcMain.handle(
    MINI_PROJECT_AGGREGATE_CHANNEL,
    async (event): Promise<ProjectAggregateDTO | null> => {
      assertSender(event.sender, manager.getWebContents())
      const projectId = manager.getBoundProjectId()
      if (!projectId) return null
      return frameworkBuilderService.getProjectAggregate(projectId)
    }
  )

  ipcMain.handle(MINI_PROJECT_LIST_CHANNEL, async (event) => {
    assertSender(event.sender, manager.getWebContents())
    return (await projectService.listSummaries()).filter((project) => project.status === 'ACTIVE')
  })

  ipcMain.handle(MINI_PROJECT_SWITCH_CHANNEL, async (event, projectId: unknown) => {
    assertSender(event.sender, manager.getWebContents())
    if (typeof projectId !== 'string' || projectId.trim().length === 0) {
      throw new Error('要切换的项目标识无效。')
    }
    const aggregate = await frameworkBuilderService.getProjectAggregate(projectId)
    if (aggregate.project.status !== 'ACTIVE') throw new Error('该项目当前不可使用。')
    await uiState.flushRequired()
    const windowState = manager.bindProject(projectId)
    uiState.updateApp({ lastSurface: 'MINI', lastOpenedProjectId: projectId })
    return {
      windowState,
      aggregate,
      projects: (await projectService.listSummaries()).filter((project) => project.status === 'ACTIVE')
    }
  })

  ipcMain.handle(
    MINI_NODE_QUICK_ACTION_CHANNEL,
    async (event, command: MiniQuickActionCommand): Promise<NodeCommandResult> => {
      assertSender(event.sender, manager.getWebContents())
      assertAcceptingActions()
      const projectId = manager.getBoundProjectId()
      if (!projectId) throw new Error('迷你窗口尚未绑定项目。')
      const result = await miniQuickActionService.execute(projectId, command)
      publishAggregate(result.aggregate)
      return result
    }
  )

  ipcMain.handle(
    MINI_WINDOW_SET_ALWAYS_ON_TOP_CHANNEL,
    (event, value: unknown, traceValue?: unknown): MiniWindowState => {
      assertSender(event.sender, manager.getWebContents())
      assertAcceptingActions()
      if (typeof value !== 'boolean') throw new Error('Always On Top value is invalid.')
      return manager.setAlwaysOnTop(value, readTrace(traceValue, 'PIN'))
    }
  )

  ipcMain.handle(MINI_WINDOW_SET_SIZE_CHANNEL, (event, preset: unknown): MiniWindowState => {
    assertSender(event.sender, manager.getWebContents())
    if (!isMiniWindowSizePreset(preset)) throw new Error('迷你窗口尺寸无效。')
    return manager.setSize(preset)
  })

  ipcMain.handle(MINI_WINDOW_MINIMIZE_CHANNEL, (event, traceValue?: unknown): MiniWindowState => {
    assertSender(event.sender, manager.getWebContents())
    assertAcceptingActions()
    return manager.minimize(readTrace(traceValue, 'MINIMIZE'))
  })

  ipcMain.handle(MINI_WINDOW_CLOSE_CHANNEL, (event, traceValue?: unknown): void => {
    assertSender(event.sender, manager.getWebContents())
    if (closing) return
    closing = true
    const trace = readTrace(traceValue, 'CLOSE')
    uiState.updateApp({ lastSurface: 'MINI' })
    manager.beginApplicationClose(trace)
    requestApplicationQuit()
  })
}

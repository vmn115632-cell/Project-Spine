import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { ProjectAggregateDTO } from '../../models/node'
import {
  type MiniQuickActionCommand,
  type MiniWindowControlAction,
  type MiniWindowControlTrace,
  type MiniWindowSizePreset,
  type MiniWindowState
} from '../../models/miniWindow'
import type { MiniProjectUiState, WorkspaceUiStateV1 } from '../../models/uiState'
import type { ProjectSummaryDTO } from '../../models/project'
import { MiniHeader } from '../mini-mode/MiniHeader'
import { MiniFooter } from '../mini-mode/MiniFooter'
import { MiniProjectMap } from '../mini-mode/MiniProjectMap'
import { miniProjectTree } from '../mini-mode/miniMapModel'

export function MiniWindow(): React.JSX.Element {
  const [windowState, setWindowState] = useState<MiniWindowState | null>(null)
  const [aggregate, setAggregate] = useState<ProjectAggregateDTO | null>(null)
  const [workspaceUi, setWorkspaceUi] = useState<WorkspaceUiStateV1 | null>(null)
  const [projects, setProjects] = useState<ProjectSummaryDTO[]>([])
  const [isPending, setIsPending] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const switchSequence = useRef(0)
  const activeProjectId = useRef<string | null>(null)
  const controlPointerTimes = useRef<Partial<Record<MiniWindowControlAction, number>>>({})

  const recordControlPointer = (action: MiniWindowControlAction): void => {
    controlPointerTimes.current[action] = Date.now()
  }

  const createControlTrace = (action: MiniWindowControlAction): MiniWindowControlTrace => {
    const clickAt = Date.now()
    const pointerAt = controlPointerTimes.current[action] ?? clickAt
    delete controlPointerTimes.current[action]
    return {
      traceId: `${action.toLowerCase()}-${clickAt}-${Math.random().toString(36).slice(2, 9)}`,
      action,
      rendererPointerAt: pointerAt,
      rendererClickAt: clickAt
    }
  }

  useEffect(() => {
    let isMounted = true
    void Promise.all([
      window.projectSpineMini.getMiniWindowState(),
      window.projectSpineMini.getMiniProjectAggregate(),
      window.projectSpineMini.listMiniProjects(),
      window.projectSpineMini.getWorkspaceUiState()
    ])
      .then(([nextWindowState, nextAggregate, nextProjects, nextWorkspaceUi]) => {
        if (!isMounted) return
        setWindowState(nextWindowState)
        setAggregate(nextAggregate)
        activeProjectId.current = nextAggregate?.project.id ?? null
        setProjects(nextProjects)
        setWorkspaceUi(nextWorkspaceUi)
      })
      .catch((cause: unknown) => {
        if (isMounted) setError(cause instanceof Error ? cause.message : '项目脉络读取失败。')
      })
    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => window.projectSpineMini.onMiniProjectAggregateChanged((nextAggregate) => {
    setProjects((current) => current.map((project) => project.id === nextAggregate.project.id
      ? {
          ...nextAggregate.project,
          nodeCount: nextAggregate.nodes.length,
          progressPercent: nextAggregate.progressPercent,
          currentNode: nextAggregate.currentNode,
          nextNode: nextAggregate.nextNode,
          blockedCount: nextAggregate.blockedCount
        }
      : project
    ))
    if (nextAggregate.project.id === activeProjectId.current) setAggregate(nextAggregate)
  }), [])

  const root = useMemo(() => (aggregate ? miniProjectTree(aggregate) : null), [aggregate])

  const updateAlwaysOnTop = async (): Promise<void> => {
    if (!windowState) return
    const previous = windowState
    const nextValue = !windowState.alwaysOnTop
    const trace = createControlTrace('PIN')
    setWindowState({ ...windowState, alwaysOnTop: nextValue })
    setIsPending(true)
    setError(null)
    try {
      setWindowState(
        await window.projectSpineMini.setMiniAlwaysOnTop(nextValue, trace)
      )
    } catch (cause) {
      setWindowState(previous)
      setError(cause instanceof Error ? cause.message : '置顶状态修改失败。')
    } finally {
      setIsPending(false)
    }
  }

  const updateSize = async (preset: MiniWindowSizePreset): Promise<void> => {
    setIsPending(true)
    setError(null)
    try {
      setWindowState(await window.projectSpineMini.setMiniWindowSize(preset))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '窗口尺寸修改失败。')
    } finally {
      setIsPending(false)
    }
  }

  const closeWindow = (): void => {
    if (isClosing) return
    const trace = createControlTrace('CLOSE')
    setIsClosing(true)
    setError(null)
    void window.projectSpineMini.closeMiniWindow(trace).catch((cause: unknown) => {
      setIsClosing(false)
      setError(cause instanceof Error ? cause.message : '未能保存，请重试。')
    })
  }

  const minimizeWindow = (): void => {
    const trace = createControlTrace('MINIMIZE')
    void window.projectSpineMini.minimizeMiniWindow(trace).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : '窗口最小化失败。')
    })
  }

  const switchProject = async (projectId: string): Promise<void> => {
    if (projectId === activeProjectId.current || isPending) return
    const sequence = ++switchSequence.current
    setIsPending(true)
    setError(null)
    try {
      const result = await window.projectSpineMini.switchMiniProject(projectId)
      if (sequence !== switchSequence.current) return
      activeProjectId.current = result.aggregate.project.id
      setWindowState(result.windowState)
      setAggregate(result.aggregate)
      setProjects(result.projects)
      setWorkspaceUi(await window.projectSpineMini.getWorkspaceUiState())
    } catch (cause) {
      if (sequence === switchSequence.current) {
        setError(cause instanceof Error ? cause.message : '项目切换失败，仍保留当前项目。')
      }
    } finally {
      if (sequence === switchSequence.current) setIsPending(false)
    }
  }

  const openMainWindow = async (nodeId?: string): Promise<void> => {
    setIsPending(true)
    setError(null)
    try {
      await window.projectSpineMini.openMainWindow(nodeId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '主界面打开失败。')
    } finally {
      setIsPending(false)
    }
  }

  const runQuickAction = async (command: MiniQuickActionCommand): Promise<void> => {
    const result = await window.projectSpineMini.runMiniQuickAction(command)
    if (result.aggregate.project.id === activeProjectId.current) {
      setAggregate(result.aggregate)
    }
  }

  const persistMiniUi = useCallback((state: MiniProjectUiState): Promise<void> | void => {
    if (!aggregate) return
    return window.projectSpineMini.updateMiniUiState({
      projectId: aggregate.project.id,
      state
    })
  }, [aggregate])

  if (!windowState || !workspaceUi) {
    return (
      <main className={`mini-shell ${isClosing ? 'is-closing' : ''}`}>
        <header className="mini-bootstrap-header">
          <div className="mini-brand">
            <span className="mini-brand__mark" aria-hidden="true">S</span>
            <strong>Project Spine</strong>
          </div>
          <div className="mini-map-header__actions">
            <button type="button" className="mini-minimize" aria-label="最小化迷你窗口"
              onPointerDown={() => recordControlPointer('MINIMIZE')} onClick={minimizeWindow}>—</button>
            <button type="button" className="mini-close" aria-label="关闭迷你窗口"
              onPointerDown={() => recordControlPointer('CLOSE')} onClick={closeWindow}>×</button>
          </div>
        </header>
        <section className="mini-bootstrap-state" role={error ? 'alert' : 'status'}>
          <span aria-hidden="true">{error ? '!' : '⌁'}</span>
          <h1>{error ? '项目脉络暂时不可用' : '正在定位项目脉络'}</h1>
          <p>{error ?? '正在读取当前项目与执行位置。'}</p>
        </section>
      </main>
    )
  }

  if (!aggregate || !root) {
    return (
      <main className={`mini-shell ${isClosing ? 'is-closing' : ''}`}>
        <header className="mini-bootstrap-header">
          <div className="mini-brand"><span className="mini-brand__mark" aria-hidden="true">S</span><strong>Project Spine</strong></div>
          <div className="mini-map-header__actions">
            <button type="button" className="mini-minimize" aria-label="最小化迷你窗口"
              onPointerDown={() => recordControlPointer('MINIMIZE')} onClick={minimizeWindow}>—</button>
            <button type="button" className="mini-close" aria-label="关闭迷你窗口"
              onPointerDown={() => recordControlPointer('CLOSE')} onClick={closeWindow}>×</button>
          </div>
        </header>
        <button
          type="button"
          className="mini-bootstrap-state mini-bootstrap-state--cta"
          aria-label="打开主界面创建或导入项目"
          onClick={() => void openMainWindow()}>
          <span aria-hidden="true">＋</span>
          <h1>还没有项目</h1>
          <p>创建或导入项目后，这里会恢复你的工作现场。</p>
          <span className="mini-bootstrap-state__action">创建 / 导入项目</span>
        </button>
      </main>
    )
  }

  return (
    <main className={`mini-shell ${isClosing ? 'is-closing' : ''}`}>
      <MiniHeader
        aggregate={aggregate}
        root={root}
        windowState={windowState}
        isPending={isPending}
        projects={projects}
        onSwitchProject={(projectId) => void switchProject(projectId)}
        onToggleAlwaysOnTop={() => void updateAlwaysOnTop()}
        onPinPointerDown={() => recordControlPointer('PIN')}
        onMinimize={minimizeWindow}
        onMinimizePointerDown={() => recordControlPointer('MINIMIZE')}
        onClose={closeWindow}
        onClosePointerDown={() => recordControlPointer('CLOSE')}
      />
      <MiniProjectMap aggregate={aggregate} sizePreset={windowState.sizePreset}
        initialUiState={workspaceUi.miniByProject[aggregate.project.id]}
        onUiStateChange={persistMiniUi}
        onRunQuickAction={runQuickAction}
        onOpenNodeInMain={openMainWindow} />
      {error && <p className="mini-error" role="alert">{error}</p>}
      <MiniFooter
        size={windowState.sizePreset}
        disabled={isPending}
        onOpenMain={() => void openMainWindow()}
        onSizeChange={(preset) => void updateSize(preset)}
      />
    </main>
  )
}

import {
  createDefaultWorkspaceUiState,
  normalizeWorkspaceUiState,
  type AppUiStatePatch,
  type MainUiStateUpdate,
  type MiniProjectUiState,
  type MiniUiStateUpdate,
  type MiniWindowUiState,
  type WorkspaceUiStateV1
} from '../../src/models/uiState'
import type { ProjectRepository } from '../storage/projectRepository'
import type { UiStateRepository } from '../storage/sqliteUiStateRepository'

const SAVE_DELAY_MS = 400

export class UiStateService {
  private state = createDefaultWorkspaceUiState()
  private timer: ReturnType<typeof setTimeout> | null = null
  private dirty = false
  private shuttingDown = false

  constructor(
    private readonly repository: UiStateRepository,
    private readonly projects: ProjectRepository
  ) {}

  async initialize(): Promise<WorkspaceUiStateV1> {
    this.state = normalizeWorkspaceUiState(await this.repository.load())
    const lastProject = this.state.lastOpenedProjectId
      ? await this.projects.findById(this.state.lastOpenedProjectId)
      : null
    if (lastProject?.status !== 'ACTIVE') {
      this.state.lastOpenedProjectId = null
      this.state.lastSurface = 'MAIN'
    }
    return this.getState()
  }

  getState(): WorkspaceUiStateV1 {
    return structuredClone(this.state)
  }

  updateApp(patch: AppUiStatePatch): void {
    this.state = normalizeWorkspaceUiState({ ...this.state, ...patch })
    this.scheduleSave()
  }

  updateMain(update: MainUiStateUpdate): void {
    this.state.mainByProject[update.projectId] = normalizeWorkspaceUiState({
      ...this.state,
      mainByProject: { [update.projectId]: update.state }
    }).mainByProject[update.projectId]!
    this.state.lastOpenedProjectId = update.projectId
    this.scheduleSave()
  }

  updateMini(update: MiniUiStateUpdate): void {
    this.state.miniByProject[update.projectId] = normalizeWorkspaceUiState({
      ...this.state,
      miniByProject: { [update.projectId]: update.state }
    }).miniByProject[update.projectId]!
    this.state.lastOpenedProjectId = update.projectId
    this.scheduleSave()
  }

  updateMiniWindow(patch: Partial<MiniWindowUiState>): void {
    this.state = normalizeWorkspaceUiState({
      ...this.state,
      miniWindow: { ...this.state.miniWindow, ...patch }
    })
    this.scheduleSave()
  }

  clearStaleMiniScroll(projectId: string, next: Pick<MiniProjectUiState, 'currentNodeId' | 'structureKey'>): void {
    const saved = this.state.miniByProject[projectId]
    if (!saved || (saved.currentNodeId === next.currentNodeId && saved.structureKey === next.structureKey)) return
    this.state.miniByProject[projectId] = { ...saved, ...next, scrollTop: 0 }
    this.scheduleSave()
  }

  removeProject(projectId: string, fallbackProjectId: string | null): void {
    delete this.state.mainByProject[projectId]
    delete this.state.miniByProject[projectId]
    if (this.state.lastOpenedProjectId === projectId) this.state.lastOpenedProjectId = fallbackProjectId
    this.scheduleSave()
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (!this.dirty) return
    this.dirty = false
    try {
      await this.repository.save(this.getState())
    } catch (error) {
      this.dirty = true
      if (!this.shuttingDown) {
        console.warn('Workspace UI state could not be saved; domain data is unaffected.', error)
      }
    }
  }

  async flushRequired(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (!this.dirty) return
    try {
      await this.repository.save(this.getState())
      this.dirty = false
    } catch (error) {
      this.dirty = true
      throw new Error('工作现场未能保存，请重试。', { cause: error })
    }
  }

  cancelPendingSaveForShutdown(): void {
    this.shuttingDown = true
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.dirty = false
  }

  private scheduleSave(): void {
    this.dirty = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      void this.flush()
    }, SAVE_DELAY_MS)
  }
}

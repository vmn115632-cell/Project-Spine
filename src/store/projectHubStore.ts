import { createStore } from 'zustand/vanilla'

import type { CreateProjectInput, ProjectSummaryDTO, UpdateProjectInput } from '../models/project'
import type { ProjectSpineBlueprintV01 } from '../models/blueprint'
import { projectHubClient } from '../services/projectHubClient'
import { uiStateClient } from '../services/uiStateClient'

type QueryStatus = 'idle' | 'loading' | 'ready' | 'error'

type MainPage =
  | { kind: 'PROJECT_HUB' }
  | { kind: 'FRAMEWORK_BUILDER'; projectId: string }

interface ProjectHubState {
  projects: ProjectSummaryDTO[]
  queryStatus: QueryStatus
  queryError: string | null
  createError: string | null
  isCreateDialogOpen: boolean
  isCreating: boolean
  isImporting: boolean
  importError: string | null
  updateError: string | null
  updatingProjectId: string | null
  deleteError: string | null
  deletingProjectId: string | null
  page: MainPage
  initializeWorkspace: () => Promise<void>
  loadProjects: () => Promise<void>
  openCreateDialog: () => void
  closeCreateDialog: () => void
  createProject: (input: CreateProjectInput) => Promise<boolean>
  importProjectBlueprint: (blueprint: ProjectSpineBlueprintV01) => Promise<boolean>
  clearImportError: () => void
  clearUpdateError: () => void
  clearDeleteError: () => void
  updateProject: (
    projectId: string,
    expectedRevision: number,
    input: Pick<UpdateProjectInput, 'name' | 'goal'>
  ) => Promise<boolean>
  deleteProject: (projectId: string, expectedName: string) => Promise<boolean>
  openProject: (projectId: string) => void
  returnToHub: () => void
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请重试。'
}

function sortProjects(projects: ProjectSummaryDTO[]): ProjectSummaryDTO[] {
  return [...projects].sort((left, right) => {
    if (left.isStarred !== right.isStarred) return left.isStarred ? -1 : 1
    return right.updatedAt - left.updatedAt
  })
}

export const projectHubStore = createStore<ProjectHubState>()((set, get) => ({
  projects: [],
  queryStatus: 'idle',
  queryError: null,
  createError: null,
  isCreateDialogOpen: false,
  isCreating: false,
  isImporting: false,
  importError: null,
  updateError: null,
  updatingProjectId: null,
  deleteError: null,
  deletingProjectId: null,
  page: { kind: 'PROJECT_HUB' },

  initializeWorkspace: async () => {
    set({ queryStatus: 'loading', queryError: null })
    try {
      const [projects, uiState] = await Promise.all([
        projectHubClient.listProjectSummaries(),
        uiStateClient.get()
      ])
      const restored = projects.find((project) =>
        project.id === uiState.lastOpenedProjectId && project.status === 'ACTIVE'
      )
      set({
        projects,
        queryStatus: 'ready',
        page: restored ? { kind: 'FRAMEWORK_BUILDER', projectId: restored.id } : { kind: 'PROJECT_HUB' }
      })
      if (!restored && uiState.lastOpenedProjectId) {
        void uiStateClient.updateApp({ lastOpenedProjectId: null })
      }
    } catch (error: unknown) {
      set({ queryStatus: 'error', queryError: errorMessage(error), page: { kind: 'PROJECT_HUB' } })
    }
  },

  loadProjects: async () => {
    set({ queryStatus: 'loading', queryError: null })

    try {
      const projects = await projectHubClient.listProjectSummaries()
      set({ projects, queryStatus: 'ready' })
    } catch (error: unknown) {
      set({ queryStatus: 'error', queryError: errorMessage(error) })
    }
  },

  openCreateDialog: () => {
    set({ isCreateDialogOpen: true, createError: null })
  },

  closeCreateDialog: () => {
    if (!get().isCreating) {
      set({ isCreateDialogOpen: false, createError: null })
    }
  },

  createProject: async (input) => {
    if (get().isCreating) {
      return false
    }

    set({ isCreating: true, createError: null })

    try {
      const project = await projectHubClient.createProject(input)
      set((state) => ({
        projects: [project, ...state.projects],
        isCreating: false,
        isCreateDialogOpen: false,
        page: { kind: 'FRAMEWORK_BUILDER', projectId: project.id }
      }))
      void uiStateClient.updateApp({ lastOpenedProjectId: project.id })
      return true
    } catch (error: unknown) {
      set({ isCreating: false, createError: errorMessage(error) })
      return false
    }
  },

  importProjectBlueprint: async (blueprint) => {
    if (get().isImporting) return false
    set({ isImporting: true, importError: null })
    try {
      const project = await projectHubClient.importProjectBlueprint({ blueprint })
      set((state) => ({
        projects: [project, ...state.projects.filter((item) => item.id !== project.id)],
        isImporting: false,
        page: { kind: 'FRAMEWORK_BUILDER', projectId: project.id }
      }))
      void uiStateClient.updateApp({ lastOpenedProjectId: project.id })
      return true
    } catch (error: unknown) {
      set({ isImporting: false, importError: errorMessage(error) })
      return false
    }
  },

  clearImportError: () => set({ importError: null }),

  clearUpdateError: () => set({ updateError: null }),
  clearDeleteError: () => set({ deleteError: null }),

  updateProject: async (projectId, expectedRevision, input) => {
    if (get().updatingProjectId) return false
    set({ updatingProjectId: projectId, updateError: null })
    try {
      const result = await projectHubClient.updateProject({
        projectId,
        expectedRevision,
        name: input.name,
        goal: input.goal
      })
      set((state) => ({
        projects: sortProjects(state.projects.map((project) =>
          project.id === projectId ? result.summary : project
        )),
        updatingProjectId: null
      }))
      return true
    } catch (error) {
      set({ updatingProjectId: null, updateError: errorMessage(error) })
      return false
    }
  },

  deleteProject: async (projectId, expectedName) => {
    if (get().deletingProjectId) return false
    set({ deletingProjectId: projectId, deleteError: null })
    try {
      const result = await projectHubClient.deleteProject({ projectId, expectedName, confirmed: true })
      const fallbackId = result.projects.find((project) => project.status === 'ACTIVE')?.id ?? null
      set({ projects: result.projects, deletingProjectId: null, page: { kind: 'PROJECT_HUB' } })
      void uiStateClient.updateApp({ lastOpenedProjectId: fallbackId })
      return true
    } catch (error) {
      set({ deletingProjectId: null, deleteError: errorMessage(error) })
      return false
    }
  },

  openProject: (projectId) => {
    if (get().projects.some((project) => project.id === projectId)) {
      set({ page: { kind: 'FRAMEWORK_BUILDER', projectId } })
      void uiStateClient.updateApp({ lastOpenedProjectId: projectId })
    }
  },

  returnToHub: () => {
    set({ page: { kind: 'PROJECT_HUB' } })
    void uiStateClient.updateApp({ lastOpenedProjectId: null })
    void get().loadProjects()
  }
}))

export type { ProjectHubState }

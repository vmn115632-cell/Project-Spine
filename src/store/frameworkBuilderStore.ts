import { createStore } from 'zustand/vanilla'

import type {
  NodeType,
  ProjectAggregateDTO,
  UpdateNodeInput
} from '../models/node'
import { frameworkBuilderClient } from '../services/frameworkBuilderClient'
import { uiStateClient } from '../services/uiStateClient'
import {
  DEFAULT_SPLIT_RATIO,
  clampSplitRatio,
  type BuilderViewMode
} from '../models/uiState'
import {
  currentNodeAncestorIds,
  expandedNodeIdsOnProjectOpen,
  nodeAncestorIds,
  normalizeExpandedNodeIds
} from '../utils/nodeTreeState'

type FrameworkQueryStatus = 'idle' | 'loading' | 'ready' | 'error'
type CommandStatus = 'idle' | 'pending' | 'error'

interface CreateNodeDraft {
  parentId: string | null
  type: NodeType
  title: string
}

type UpdateNodeDraft = Omit<UpdateNodeInput, 'projectId' | 'expectedRevision'>

interface FrameworkBuilderState {
  projectId: string | null
  aggregate: ProjectAggregateDTO | null
  selectedNodeId: string | null
  expandedNodeIds: string[]
  expandedNodeIdsByProject: Record<string, string[]>
  viewMode: BuilderViewMode
  detailCollapsed: boolean
  splitRatio: number
  queryStatus: FrameworkQueryStatus
  queryError: string | null
  commandStatus: CommandStatus
  commandError: string | null
  loadProject: (projectId: string) => Promise<void>
  selectNode: (nodeId: string) => void
  toggleNodeExpanded: (nodeId: string) => void
  setViewMode: (viewMode: BuilderViewMode) => void
  setDetailCollapsed: (collapsed: boolean) => void
  setSplitRatio: (ratio: number) => void
  clearCommandError: () => void
  revealNode: (nodeId: string) => void
  syncAggregate: (aggregate: ProjectAggregateDTO) => void
  createNode: (draft: CreateNodeDraft) => Promise<boolean>
  updateNode: (draft: UpdateNodeDraft) => Promise<boolean>
  deleteNode: (nodeId: string) => Promise<boolean>
  moveNode: (nodeId: string, direction: 'UP' | 'DOWN') => Promise<boolean>
  setCurrentNode: (nodeId: string, replaceCurrentNode: boolean) => Promise<boolean>
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '无法读取项目脉络。'
}

function expansionState(
  state: FrameworkBuilderState,
  aggregate: ProjectAggregateDTO,
  additionalIds: readonly string[] = []
): Pick<FrameworkBuilderState, 'expandedNodeIds' | 'expandedNodeIdsByProject'> {
  const expandedNodeIds = normalizeExpandedNodeIds(aggregate, [
    ...state.expandedNodeIds,
    ...additionalIds,
    ...currentNodeAncestorIds(aggregate)
  ])

  return {
    expandedNodeIds,
    expandedNodeIdsByProject: {
      ...state.expandedNodeIdsByProject,
      [aggregate.project.id]: expandedNodeIds
    }
  }
}

function persistMainState(state: FrameworkBuilderState): void {
  if (!state.aggregate || typeof window === 'undefined' || !window.projectSpine) return
  void uiStateClient.updateMain({
    projectId: state.aggregate.project.id,
    state: {
      projectRevision: state.aggregate.project.revision,
      selectedNodeId: state.selectedNodeId,
      expandedNodeIds: state.expandedNodeIds,
      viewMode: state.viewMode,
      detailCollapsed: state.detailCollapsed,
      splitRatio: clampSplitRatio(state.splitRatio)
    }
  })
}

export const frameworkBuilderStore = createStore<FrameworkBuilderState>()((set, get) => ({
  projectId: null,
  aggregate: null,
  selectedNodeId: null,
  expandedNodeIds: [],
  expandedNodeIdsByProject: {},
  viewMode: 'TREE',
  detailCollapsed: false,
  splitRatio: DEFAULT_SPLIT_RATIO,
  queryStatus: 'idle',
  queryError: null,
  commandStatus: 'idle',
  commandError: null,

  loadProject: async (projectId) => {
    set({
      projectId,
      aggregate: null,
      selectedNodeId: null,
      queryStatus: 'loading',
      queryError: null,
      commandStatus: 'idle',
      commandError: null
    })

    try {
      const [aggregate, workspaceUi] = await Promise.all([
        frameworkBuilderClient.getProjectAggregate(projectId),
        uiStateClient.get()
      ])
      if (get().projectId === projectId) {
        const state = get()
        const saved = workspaceUi.mainByProject[projectId]
        const validIds = new Set([aggregate.project.id, ...aggregate.nodes.map((node) => node.id)])
        const expandedNodeIds = expandedNodeIdsOnProjectOpen(
          aggregate,
          saved?.expandedNodeIds ?? state.expandedNodeIdsByProject[projectId] ?? []
        )
        set({
          aggregate,
          selectedNodeId: saved?.selectedNodeId && validIds.has(saved.selectedNodeId)
            ? saved.selectedNodeId
            : (aggregate.currentNode?.id ?? aggregate.project.id),
          expandedNodeIds,
          viewMode: saved?.viewMode ?? 'TREE',
          detailCollapsed: saved?.detailCollapsed ?? false,
          splitRatio: clampSplitRatio(saved?.splitRatio),
          expandedNodeIdsByProject: {
            ...state.expandedNodeIdsByProject,
            [projectId]: expandedNodeIds
          },
          queryStatus: 'ready'
        })
        persistMainState(get())
      }
    } catch (error: unknown) {
      if (get().projectId === projectId) {
        set({ queryStatus: 'error', queryError: errorMessage(error) })
      }
    }
  },

  selectNode: (nodeId) => {
    set({ selectedNodeId: nodeId, commandError: null })
    persistMainState(get())
  },

  toggleNodeExpanded: (nodeId) => {
    const state = get()
    if (!state.aggregate) return

    const expandedNodeIds = state.expandedNodeIds.includes(nodeId)
      ? state.expandedNodeIds.filter((expandedId) => expandedId !== nodeId)
      : normalizeExpandedNodeIds(state.aggregate, [...state.expandedNodeIds, nodeId])

    set({
      expandedNodeIds,
      expandedNodeIdsByProject: {
        ...state.expandedNodeIdsByProject,
        [state.aggregate.project.id]: expandedNodeIds
      }
    })
    persistMainState(get())
  },

  setViewMode: (viewMode) => {
    set({ viewMode })
    persistMainState(get())
  },

  setDetailCollapsed: (detailCollapsed) => {
    set({ detailCollapsed })
    persistMainState(get())
  },

  setSplitRatio: (splitRatio) => {
    set({ splitRatio: clampSplitRatio(splitRatio) })
    persistMainState(get())
  },

  clearCommandError: () => {
    set({ commandError: null, commandStatus: 'idle' })
  },

  revealNode: (nodeId) => {
    const state = get()
    if (!state.aggregate) return
    const validIds = new Set([
      state.aggregate.project.id,
      ...state.aggregate.nodes.map((node) => node.id)
    ])
    if (!validIds.has(nodeId)) return
    set({
      selectedNodeId: nodeId,
      viewMode: 'TREE',
      detailCollapsed: false,
      commandError: null,
      ...expansionState(state, state.aggregate, nodeAncestorIds(state.aggregate, nodeId))
    })
    persistMainState(get())
  },

  syncAggregate: (aggregate) => {
    const state = get()
    if (state.projectId !== aggregate.project.id) return
    if (state.aggregate && aggregate.project.revision < state.aggregate.project.revision) return
    const validIds = new Set([aggregate.project.id, ...aggregate.nodes.map((node) => node.id)])
    set({
      aggregate,
      selectedNodeId:
        state.selectedNodeId && validIds.has(state.selectedNodeId)
          ? state.selectedNodeId
          : (aggregate.currentNode?.id ?? aggregate.project.id),
      queryStatus: 'ready',
      queryError: null,
      ...expansionState(state, aggregate)
    })
    persistMainState(get())
  },

  createNode: async (draft) => {
    const state = get()
    if (!state.aggregate || state.commandStatus === 'pending') {
      return false
    }

    set({ commandStatus: 'pending', commandError: null })
    try {
      const result = await frameworkBuilderClient.createNode({
        ...draft,
        projectId: state.aggregate.project.id,
        expectedRevision: state.aggregate.project.revision
      })
      set({
        aggregate: result.aggregate,
        selectedNodeId: result.selectedNodeId,
        commandStatus: 'idle',
        ...expansionState(get(), result.aggregate, [
          draft.parentId ?? result.aggregate.project.id
        ])
      })
      persistMainState(get())
      return true
    } catch (error: unknown) {
      set({ commandStatus: 'error', commandError: errorMessage(error) })
      return false
    }
  },

  updateNode: async (draft) => {
    const state = get()
    if (!state.aggregate || state.commandStatus === 'pending') {
      return false
    }

    set({ commandStatus: 'pending', commandError: null })
    try {
      const result = await frameworkBuilderClient.updateNode({
        ...draft,
        projectId: state.aggregate.project.id,
        expectedRevision: state.aggregate.project.revision
      })
      set({
        aggregate: result.aggregate,
        selectedNodeId: result.selectedNodeId,
        commandStatus: 'idle',
        ...expansionState(get(), result.aggregate)
      })
      persistMainState(get())
      return true
    } catch (error: unknown) {
      set({ commandStatus: 'error', commandError: errorMessage(error) })
      return false
    }
  },

  deleteNode: async (nodeId) => {
    const state = get()
    if (!state.aggregate || state.commandStatus === 'pending') {
      return false
    }

    set({ commandStatus: 'pending', commandError: null })
    try {
      const result = await frameworkBuilderClient.deleteNode({
        projectId: state.aggregate.project.id,
        expectedRevision: state.aggregate.project.revision,
        nodeId
      })
      set({
        aggregate: result.aggregate,
        selectedNodeId: result.selectedNodeId,
        commandStatus: 'idle',
        ...expansionState(get(), result.aggregate)
      })
      persistMainState(get())
      return true
    } catch (error: unknown) {
      set({ commandStatus: 'error', commandError: errorMessage(error) })
      return false
    }
  },

  moveNode: async (nodeId, direction) => {
    const state = get()
    if (!state.aggregate || state.commandStatus === 'pending') {
      return false
    }

    set({ commandStatus: 'pending', commandError: null })
    try {
      const result = await frameworkBuilderClient.moveNode({
        projectId: state.aggregate.project.id,
        expectedRevision: state.aggregate.project.revision,
        nodeId,
        direction
      })
      set({
        aggregate: result.aggregate,
        selectedNodeId: result.selectedNodeId,
        commandStatus: 'idle',
        ...expansionState(get(), result.aggregate)
      })
      persistMainState(get())
      return true
    } catch (error: unknown) {
      set({ commandStatus: 'error', commandError: errorMessage(error) })
      return false
    }
  },

  setCurrentNode: async (nodeId, replaceCurrentNode) => {
    const state = get()
    if (!state.aggregate || state.commandStatus === 'pending') {
      return false
    }

    set({ commandStatus: 'pending', commandError: null })
    try {
      const result = await frameworkBuilderClient.setCurrentNode({
        projectId: state.aggregate.project.id,
        expectedRevision: state.aggregate.project.revision,
        nodeId,
        replaceCurrentNode
      })
      set({
        aggregate: result.aggregate,
        selectedNodeId: result.selectedNodeId,
        commandStatus: 'idle',
        ...expansionState(get(), result.aggregate)
      })
      persistMainState(get())
      return true
    } catch (error: unknown) {
      set({ commandStatus: 'error', commandError: errorMessage(error) })
      return false
    }
  }
}))

export type { FrameworkBuilderState }

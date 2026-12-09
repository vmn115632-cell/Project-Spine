import assert from 'node:assert/strict'
import test from 'node:test'

import { UiStateService } from '../electron/application/uiStateService'
import type { ProjectRepository } from '../electron/storage/projectRepository'
import type { UiStateRepository } from '../electron/storage/sqliteUiStateRepository'
import {
  clampSplitRatio,
  createDefaultWorkspaceUiState,
  normalizeWorkspaceUiState,
  type WorkspaceUiStateV1
} from '../src/models/uiState'
import type { Project } from '../src/models/project'
import { canRestoreMiniScroll, miniStructureKey } from '../src/features/mini-mode/miniMapModel'
import { isVisibleWindowBounds, recoverVisibleWindowBounds } from '../src/utils/windowBounds'
import type { ProjectAggregateDTO } from '../src/models/node'
import { frameworkBuilderStore } from '../src/store/frameworkBuilderStore'

const project: Project = {
  id: 'project-1', name: 'Project Spine', goal: null, status: 'ACTIVE', isStarred: false,
  revision: 7, archivedFromStatus: null, createdAt: 1, updatedAt: 2,
  lastCompletedAt: null, lastArchivedAt: null
}

function projectRepository(found: Project | null): ProjectRepository {
  return {
    list: async () => found ? [found] : [],
    findById: async () => found,
    listAllNodes: async () => [], listNodes: async () => [],
    save: async () => undefined,
    saveNodeChanges: async () => undefined,
    saveAggregate: async () => undefined
  }
}

test('normalizes UI State v1 independently and clamps unsafe workspace values', () => {
  const state = normalizeWorkspaceUiState({
    ...createDefaultWorkspaceUiState(),
    lastSurface: 'MINI', lastOpenedProjectId: project.id,
    mainByProject: { [project.id]: {
      projectRevision: 7, selectedNodeId: 'node-1', expandedNodeIds: ['node-1', 'node-1'],
      viewMode: 'CANVAS', detailCollapsed: true, splitRatio: 99
    }},
    miniWindow: { sizePreset: 'WIDE', alwaysOnTop: true, bounds: { x: 20, y: 30, width: 520, height: 640 } }
  })
  assert.equal(state.lastSurface, 'MINI')
  assert.equal(state.mainByProject[project.id]?.splitRatio, 70)
  assert.deepEqual(state.mainByProject[project.id]?.expandedNodeIds, ['node-1'])
  assert.equal(clampSplitRatio(-5), 40)
  assert.equal(clampSplitRatio(Number.NaN), 60)
  assert.deepEqual(normalizeWorkspaceUiState({ version: 999 }), createDefaultWorkspaceUiState())
})

test('restores a valid last surface/project and safely discards an invalid project', async () => {
  const saved = { ...createDefaultWorkspaceUiState(), lastSurface: 'MINI' as const, lastOpenedProjectId: project.id }
  const valid = new UiStateService(memoryUiRepository(saved), projectRepository(project))
  assert.equal((await valid.initialize()).lastSurface, 'MINI')

  const invalid = new UiStateService(memoryUiRepository(saved), projectRepository(null))
  const fallback = await invalid.initialize()
  assert.equal(fallback.lastSurface, 'MAIN')
  assert.equal(fallback.lastOpenedProjectId, null)
})

test('debounces ordinary saves, final flushes immediately and contains UI write failure', async () => {
  let saves = 0
  const repository = memoryUiRepository(createDefaultWorkspaceUiState(), () => { saves += 1 })
  const service = new UiStateService(repository, projectRepository(project))
  await service.initialize()
  service.updateApp({ lastOpenedProjectId: project.id })
  service.updateApp({ lastSurface: 'MINI' })
  await service.flush()
  assert.equal(saves, 1)

  const failing = new UiStateService({
    load: async () => createDefaultWorkspaceUiState(),
    save: async () => { throw new Error('UI-only failure') }
  }, projectRepository(project))
  await failing.initialize()
  failing.updateApp({ lastSurface: 'MINI' })
  await assert.doesNotReject(() => failing.flush())
})

test('restores Mini scroll only when Current and structure are unchanged', () => {
  const aggregate: ProjectAggregateDTO = {
    project, nodes: [], progressPercent: 0, currentNode: null, nextNode: null, blockedCount: 0
  }
  const saved = {
    projectRevision: 7, currentNodeId: null, structureKey: miniStructureKey(aggregate),
    selectedNodeId: project.id, expandedNodeIds: [], scrollTop: 240
  }
  assert.equal(canRestoreMiniScroll(saved, aggregate), true)
  assert.equal(canRestoreMiniScroll({ ...saved, currentNodeId: 'changed' }, aggregate), false)
  assert.equal(canRestoreMiniScroll({ ...saved, structureKey: 'changed' }, aggregate), false)
})

test('restores Main workspace, validates Selected and always opens Current ancestors', async () => {
  const aggregate: ProjectAggregateDTO = {
    project,
    nodes: [
      {
        id: 'phase', projectId: project.id, parentId: null, type: 'PHASE', title: 'Phase',
        description: null, checklistItems: [], outputs: [], definitionOfDone: null, notes: null,
        sortOrder: 0, actionStatus: null, containerStatus: 'IN_PROGRESS', createdAt: 1, updatedAt: 2
      },
      {
        id: 'module', projectId: project.id, parentId: 'phase', type: 'MODULE', title: 'Module',
        description: null, checklistItems: [], outputs: [], definitionOfDone: null, notes: null,
        sortOrder: 0, actionStatus: null, containerStatus: 'IN_PROGRESS', createdAt: 1, updatedAt: 2
      },
      {
        id: 'current', projectId: project.id, parentId: 'module', type: 'TASK', title: 'Current',
        description: null, checklistItems: [], outputs: [], definitionOfDone: null, notes: null,
        sortOrder: 0, actionStatus: 'IN_PROGRESS', blockedReason: null, startedAt: 1, completedAt: null,
        decisionResult: null, decisionResultUpdatedAt: null, containerStatus: null, createdAt: 1, updatedAt: 2
      }
    ],
    progressPercent: 0, currentNode: { id: 'current', name: 'Current' }, nextNode: null, blockedCount: 0
  }
  let selectedNodeId: string | null = 'module'
  let splitRatio = 66
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    projectSpine: {
      getProjectAggregate: async () => aggregate,
      getWorkspaceUiState: async () => ({
        ...createDefaultWorkspaceUiState(),
        mainByProject: { [project.id]: {
          projectRevision: 6, selectedNodeId, expandedNodeIds: [], viewMode: 'CANVAS',
          detailCollapsed: true, splitRatio
        }}
      }),
      updateMainUiState: async () => undefined
    }
  } })

  await frameworkBuilderStore.getState().loadProject(project.id)
  let restored = frameworkBuilderStore.getState()
  assert.equal(restored.selectedNodeId, 'module')
  assert.equal(restored.viewMode, 'CANVAS')
  assert.equal(restored.detailCollapsed, true)
  assert.equal(restored.splitRatio, 66)
  assert.ok(restored.expandedNodeIds.includes('phase'))
  assert.ok(restored.expandedNodeIds.includes('module'))

  selectedNodeId = 'deleted'
  splitRatio = 5
  await frameworkBuilderStore.getState().loadProject(project.id)
  restored = frameworkBuilderStore.getState()
  assert.equal(restored.selectedNodeId, 'current')
  assert.equal(restored.splitRatio, 40)
  frameworkBuilderStore.getState().revealNode('current')
  assert.equal(frameworkBuilderStore.getState().detailCollapsed, false)
  assert.equal(frameworkBuilderStore.getState().viewMode, 'TREE')
  assert.equal(frameworkBuilderStore.getState().aggregate?.currentNode?.id, 'current')
  Reflect.deleteProperty(globalThis, 'window')
})

test('restores visible Mini bounds and rejects off-screen or barely visible bounds', () => {
  const displays = [{ x: 0, y: 0, width: 1920, height: 1040 }]
  assert.equal(isVisibleWindowBounds({ x: 100, y: 100, width: 380, height: 560 }, displays), true)
  assert.equal(isVisibleWindowBounds({ x: 5000, y: 5000, width: 380, height: 560 }, displays), false)
  assert.equal(isVisibleWindowBounds({ x: 1915, y: 1035, width: 380, height: 560 }, displays), false)
  assert.deepEqual(
    recoverVisibleWindowBounds({ x: 5000, y: 5000, width: 380, height: 560 }, displays),
    { x: 770, y: 240, width: 380, height: 560 }
  )
  assert.deepEqual(
    recoverVisibleWindowBounds({ x: -2000, y: -2000, width: 2500, height: 2500 }, displays),
    { x: 0, y: 0, width: 1920, height: 1040 }
  )
})

function memoryUiRepository(
  initial: WorkspaceUiStateV1,
  onSave: (state: WorkspaceUiStateV1) => void = () => undefined
): UiStateRepository {
  let state = structuredClone(initial)
  return {
    load: async () => structuredClone(state),
    save: async (next) => { state = structuredClone(next); onSave(next) }
  }
}

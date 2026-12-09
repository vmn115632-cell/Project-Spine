import assert from 'node:assert/strict'
import { test } from 'node:test'

import { actionStatusOptions, nodeStatusVisual } from '../src/features/framework-builder/nodePresentation'
import type { NodeDTO, ProjectAggregateDTO } from '../src/models/node'
import { frameworkBuilderStore } from '../src/store/frameworkBuilderStore'
import {
  currentNodeAncestorIds,
  expandedNodeIdsOnProjectOpen,
  nodeAncestorIds,
  normalizeExpandedNodeIds
} from '../src/utils/nodeTreeState'

const timestamp = Date.UTC(2026, 8, 14, 12, 0, 0)
const base = {
  projectId: 'project-1',
  description: null,
  checklistItems: [],
  outputs: [],
  definitionOfDone: null,
  notes: null,
  createdAt: timestamp,
  updatedAt: timestamp
}

const nodes: NodeDTO[] = [
  {
    ...base,
    id: 'phase-current',
    parentId: null,
    type: 'PHASE',
    title: '当前阶段',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'module-current',
    parentId: 'phase-current',
    type: 'MODULE',
    title: '当前模块',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'task-current',
    parentId: 'module-current',
    type: 'TASK',
    title: '当前任务',
    sortOrder: 0,
    actionStatus: 'IN_PROGRESS',
    blockedReason: null,
    startedAt: timestamp,
    completedAt: null,
    decisionResult: null,
    decisionResultUpdatedAt: null,
    containerStatus: null
  },
  {
    ...base,
    id: 'phase-saved',
    parentId: null,
    type: 'PHASE',
    title: '已浏览阶段',
    sortOrder: 1,
    actionStatus: null,
    containerStatus: 'EMPTY'
  }
]

const aggregate: ProjectAggregateDTO = {
  project: {
    id: 'project-1',
    name: 'Project Spine',
    goal: null,
    status: 'ACTIVE',
    isStarred: false,
    revision: 1,
    archivedFromStatus: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastCompletedAt: null,
    lastArchivedAt: null
  },
  nodes,
  progressPercent: 0,
  currentNode: { id: 'task-current', name: '当前任务' },
  nextNode: null,
  blockedCount: 0
}

test('opens every Current Node ancestor and preserves valid saved branches', () => {
  assert.deepEqual(currentNodeAncestorIds(aggregate), [
    'project-1',
    'phase-current',
    'module-current'
  ])

  const expanded = expandedNodeIdsOnProjectOpen(aggregate, [
    'phase-saved',
    'missing-node',
    'task-current'
  ])

  assert.deepEqual(expanded, [
    'project-1',
    'phase-saved',
    'phase-current',
    'module-current'
  ])
})

test('removes deleted and leaf IDs from expanded state', () => {
  assert.deepEqual(
    normalizeExpandedNodeIds(aggregate, ['phase-current', 'task-current', 'deleted']),
    ['phase-current']
  )
})

test('maps frozen statuses to the Phase 5C visual language', () => {
  assert.equal(nodeStatusVisual.NOT_STARTED.icon, '○')
  assert.equal(nodeStatusVisual.IN_PROGRESS.icon, '▶')
  assert.equal(nodeStatusVisual.COMPLETED.icon, '✓')
  assert.equal(nodeStatusVisual.BLOCKED.icon, '!')
  assert.equal(nodeStatusVisual.EMPTY.icon, '—')
})

test('exposes every supported direct action transition in editors', () => {
  assert.deepEqual(actionStatusOptions('NOT_STARTED'), ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED'])
  assert.deepEqual(actionStatusOptions('IN_PROGRESS'), ['IN_PROGRESS', 'NOT_STARTED', 'BLOCKED', 'COMPLETED'])
  assert.deepEqual(actionStatusOptions('BLOCKED'), ['BLOCKED', 'NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'])
  assert.deepEqual(actionStatusOptions('COMPLETED'), ['COMPLETED', 'NOT_STARTED', 'IN_PROGRESS'])
})

test('keeps Selected Node independent from Current Node', () => {
  frameworkBuilderStore.setState({
    aggregate,
    projectId: aggregate.project.id,
    selectedNodeId: aggregate.currentNode?.id ?? null
  })

  frameworkBuilderStore.getState().selectNode('phase-saved')

  assert.equal(frameworkBuilderStore.getState().selectedNodeId, 'phase-saved')
  assert.equal(frameworkBuilderStore.getState().aggregate?.currentNode?.id, 'task-current')
})

test('reveals a Mini navigation target in Main without changing Current', () => {
  frameworkBuilderStore.setState({
    aggregate,
    projectId: aggregate.project.id,
    selectedNodeId: 'phase-saved',
    expandedNodeIds: ['project-1', 'phase-saved'],
    expandedNodeIdsByProject: { 'project-1': ['project-1', 'phase-saved'] }
  })

  assert.deepEqual(nodeAncestorIds(aggregate, 'task-current'), [
    'project-1',
    'phase-current',
    'module-current'
  ])

  frameworkBuilderStore.getState().revealNode('task-current')
  const state = frameworkBuilderStore.getState()
  assert.equal(state.selectedNodeId, 'task-current')
  assert.ok(state.expandedNodeIds.includes('phase-saved'))
  assert.ok(state.expandedNodeIds.includes('phase-current'))
  assert.ok(state.expandedNodeIds.includes('module-current'))
  assert.equal(state.aggregate?.currentNode?.id, 'task-current')
  assert.equal(state.aggregate?.project.revision, aggregate.project.revision)
})

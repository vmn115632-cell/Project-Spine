import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildCanvasGraph } from '../src/features/framework-builder/canvasModel'
import type { NodeDTO, ProjectAggregateDTO } from '../src/models/node'

const timestamp = Date.UTC(2026, 8, 15, 9, 0, 0)
const base = {
  projectId: 'project-canvas',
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
    id: 'phase-build',
    parentId: null,
    type: 'PHASE',
    title: 'Build',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'module-core',
    parentId: 'phase-build',
    type: 'MODULE',
    title: 'Core',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'task-first',
    parentId: 'module-core',
    type: 'TASK',
    title: 'First task',
    sortOrder: 0,
    actionStatus: 'NOT_STARTED',
    blockedReason: null,
    startedAt: null,
    completedAt: null,
    decisionResult: null,
    decisionResultUpdatedAt: null,
    containerStatus: null
  },
  {
    ...base,
    id: 'decision-current',
    parentId: 'module-core',
    type: 'DECISION',
    title: 'Current decision',
    sortOrder: 1,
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
    id: 'phase-release',
    parentId: null,
    type: 'PHASE',
    title: 'Release',
    sortOrder: 1,
    actionStatus: null,
    containerStatus: 'EMPTY'
  }
]

const aggregate: ProjectAggregateDTO = {
  project: {
    id: 'project-canvas',
    name: 'Canvas Project',
    goal: null,
    status: 'ACTIVE',
    isStarred: false,
    revision: 2,
    archivedFromStatus: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastCompletedAt: null,
    lastArchivedAt: null
  },
  nodes,
  progressPercent: 0,
  currentNode: { id: 'decision-current', name: 'Current decision' },
  nextNode: { id: 'task-first', name: 'First task' },
  blockedCount: 0
}

test('maps every Project node and direct relationship to the Canvas graph', () => {
  const graph = buildCanvasGraph(aggregate, 'task-first')

  assert.equal(graph.nodes.length, aggregate.nodes.length + 1)
  assert.equal(graph.edges.length, aggregate.nodes.length)
  assert.deepEqual(
    new Set(graph.edges.map((edge) => `${edge.source}->${edge.target}`)),
    new Set([
      'project-canvas->phase-build',
      'phase-build->module-core',
      'module-core->task-first',
      'module-core->decision-current',
      'project-canvas->phase-release'
    ])
  )
})

test('places parents above children and preserves sibling order', () => {
  const { nodes: canvasNodes } = buildCanvasGraph(aggregate, 'task-first')
  const byId = new Map(canvasNodes.map((node) => [node.id, node]))

  assert.ok((byId.get('project-canvas')?.position.y ?? 0) < (byId.get('phase-build')?.position.y ?? 0))
  assert.ok((byId.get('phase-build')?.position.y ?? 0) < (byId.get('module-core')?.position.y ?? 0))
  assert.ok((byId.get('module-core')?.position.y ?? 0) < (byId.get('task-first')?.position.y ?? 0))
  assert.ok((byId.get('phase-build')?.position.x ?? 0) < (byId.get('phase-release')?.position.x ?? 0))
  assert.ok((byId.get('task-first')?.position.x ?? 0) < (byId.get('decision-current')?.position.x ?? 0))
})

test('projects shared Selected, Current, type and status data without mutation', () => {
  const before = structuredClone(aggregate)
  const { nodes: canvasNodes } = buildCanvasGraph(aggregate, 'task-first')
  const byId = new Map(canvasNodes.map((node) => [node.id, node]))

  assert.equal(byId.get('task-first')?.selected, true)
  assert.equal(byId.get('task-first')?.data.statusIcon, '○')
  assert.equal(byId.get('decision-current')?.data.isCurrent, true)
  assert.equal(byId.get('decision-current')?.data.typeLabel, '决策')
  assert.equal(byId.get('phase-release')?.data.statusIcon, '—')
  assert.deepEqual(aggregate, before)
})

test('produces a deterministic layout for the same aggregate', () => {
  assert.deepEqual(
    buildCanvasGraph(aggregate, 'decision-current'),
    buildCanvasGraph(aggregate, 'decision-current')
  )
})

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { NodeTree } from '../src/features/framework-builder/NodeTree'
import { TreeNode } from '../src/features/framework-builder/TreeNode'
import { clickComponentButton } from './componentClick'
import {
  buildProjectTree,
  getTreePath
} from '../src/features/framework-builder/treeModel'
import type { NodeDTO, ProjectAggregateDTO } from '../src/models/node'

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
    id: 'phase-1',
    parentId: null,
    type: 'PHASE',
    title: '产品设计',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'module-1',
    parentId: 'phase-1',
    type: 'MODULE',
    title: '核心模块',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'module-2',
    parentId: 'module-1',
    type: 'MODULE',
    title: '深层模块',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'task-1',
    parentId: 'module-2',
    type: 'TASK',
    title: '完成只读树',
    sortOrder: 0,
    actionStatus: 'COMPLETED',
    blockedReason: null,
    startedAt: timestamp,
    completedAt: timestamp,
    decisionResult: null,
    decisionResultUpdatedAt: null,
    containerStatus: null
  },
  {
    ...base,
    id: 'decision-1',
    parentId: 'module-2',
    type: 'DECISION',
    title: '确认展示方案',
    sortOrder: 1,
    actionStatus: 'BLOCKED',
    blockedReason: '等待评审',
    startedAt: null,
    completedAt: null,
    decisionResult: null,
    decisionResultUpdatedAt: null,
    containerStatus: null
  },
  {
    ...base,
    id: 'task-2',
    parentId: 'phase-1',
    type: 'TASK',
    title: '当前验收',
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
    id: 'phase-2',
    parentId: null,
    type: 'PHASE',
    title: '发布',
    sortOrder: 1,
    actionStatus: null,
    containerStatus: 'EMPTY'
  }
]

const aggregate: ProjectAggregateDTO = {
  project: {
    id: 'project-1',
    name: 'Project Spine',
    goal: '验证项目脉络树。',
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
  progressPercent: 33,
  currentNode: { id: 'task-2', name: '当前验收' },
  nextNode: null,
  blockedCount: 1
}

test('builds an ordered multi-level project tree', () => {
  const tree = buildProjectTree(aggregate)

  assert.equal(tree.type, 'PROJECT')
  assert.deepEqual(tree.children.map((node) => node.id), ['phase-1', 'phase-2'])
  assert.equal(tree.children[0]?.children[0]?.id, 'module-1')
  assert.equal(tree.children[0]?.children[0]?.children[0]?.id, 'module-2')
  assert.deepEqual(
    tree.children[0]?.children[0]?.children[0]?.children.map((node) => node.id),
    ['task-1', 'decision-1']
  )
})

test('renders every frozen node type and readable statuses', () => {
  const markup = renderToStaticMarkup(
    <NodeTree
      aggregate={aggregate}
      selectedNodeId={aggregate.project.id}
      expandedNodeIds={['project-1', 'phase-1', 'module-1', 'module-2']}
      onSelect={() => undefined}
      onToggle={() => undefined}
    />
  )

  for (const label of ['项目', '阶段', '模块', '任务', '决策']) {
    assert.match(markup, new RegExp(`>${label}<`))
  }

  for (const label of ['进行中', '已完成', '已阻塞', '空']) {
    assert.match(markup, new RegExp(`>${label}<`))
  }

  assert.match(markup, /role="tree"/)
  assert.match(markup, /aria-level="5"/)
  assert.ok(markup.indexOf('完成只读树') < markup.indexOf('确认展示方案'))
})

test('hides descendants of a collapsed branch', () => {
  const markup = renderToStaticMarkup(
    <NodeTree
      aggregate={aggregate}
      selectedNodeId={aggregate.project.id}
      expandedNodeIds={['project-1']}
      onSelect={() => undefined}
      onToggle={() => undefined}
    />
  )

  assert.match(markup, /产品设计/)
  assert.doesNotMatch(markup, /核心模块/)
  assert.match(markup, /aria-expanded="false"/)
})

test('returns the complete selected node path', () => {
  const path = getTreePath(buildProjectTree(aggregate), 'task-1')

  assert.deepEqual(
    path.map((item) => item.title),
    ['Project Spine', '产品设计', '核心模块', '深层模块', '完成只读树']
  )
})

test('main tree row selection and disclosure dispatch independent actions', () => {
  const selected: string[] = []
  const toggled: string[] = []
  const tree = TreeNode({
    item: buildProjectTree(aggregate), selectedNodeId: 'task-2', currentNodeId: 'task-2',
    expandedNodeIds: ['project-1'], onSelect: (id) => selected.push(id), onToggle: (id) => toggled.push(id)
  })
  clickComponentButton(tree, 'tree-node__select')
  assert.deepEqual(selected, ['project-1'])
  assert.deepEqual(toggled, [])
  clickComponentButton(tree, 'tree-node__disclosure')
  assert.deepEqual(selected, ['project-1'])
  assert.deepEqual(toggled, ['project-1'])
})

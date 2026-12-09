import assert from 'node:assert/strict'
import test from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { MiniHeader } from '../src/features/mini-mode/MiniHeader'
import { MiniProjectMap } from '../src/features/mini-mode/MiniProjectMap'
import { MiniTreeNode } from '../src/features/mini-mode/MiniTreeNode'
import { MiniDisplaySettings } from '../src/features/mini-mode/MiniDisplaySettings'
import { MiniPhaseSpine } from '../src/features/mini-mode/MiniPhaseSpine'
import { clickComponentButton } from './componentClick'
import {
  miniCurrentPathIds,
  miniCurrentPathLabel,
  miniDefaultExpandedIds,
  miniProjectTree,
  reconcileMiniProjectTree,
  miniPathGoals,
  resolveMiniExpansion,
  miniCurrentPhase,
  miniPhaseSummary,
  miniNodeSummary,
  miniImportantMatter,
  miniNodeGeometry,
  miniNodeLane,
  miniStatusPointGeometry,
  toggleMiniExpandedNode,
  visibleMiniNodeIds
} from '../src/features/mini-mode/miniMapModel'
import type { NodeDTO, ProjectAggregateDTO } from '../src/models/node'
import type { MiniWindowState } from '../src/models/miniWindow'

test('reuses unchanged Mini tree branches after an aggregate update', () => {
  const previous = miniProjectTree(aggregate)
  const changedAggregate: ProjectAggregateDTO = {
    ...aggregate,
    nodes: aggregate.nodes.map((node) => node.type === 'TASK' && node.id === 'task-research'
      ? { ...node, actionStatus: 'NOT_STARTED', completedAt: null }
      : node)
  }
  const next = reconcileMiniProjectTree(previous, miniProjectTree(changedAggregate))

  assert.notEqual(next, previous)
  assert.notEqual(next.children[0], previous.children[0])
  assert.equal(next.children[1], previous.children[1])
  assert.equal(next.children[2], previous.children[2])
})

const timestamp = Date.UTC(2026, 8, 15, 4, 0, 0)
const base = {
  projectId: 'project-mini-map',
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
    id: 'phase-discovery',
    parentId: null,
    type: 'PHASE',
    title: 'Discovery',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'COMPLETED'
  },
  {
    ...base,
    id: 'task-research',
    parentId: 'phase-discovery',
    type: 'TASK',
    title: 'Research complete',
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
    id: 'phase-build',
    parentId: null,
    type: 'PHASE',
    title: 'Build',
    sortOrder: 1,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'module-workflow',
    parentId: 'phase-build',
    type: 'MODULE',
    title: 'Workflow',
    sortOrder: 0,
    actionStatus: null,
    containerStatus: 'IN_PROGRESS'
  },
  {
    ...base,
    id: 'task-router',
    parentId: 'module-workflow',
    type: 'TASK',
    title: 'Define router',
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
    id: 'decision-routing',
    parentId: 'module-workflow',
    type: 'DECISION',
    title: 'Routing policy',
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
    id: 'module-tools',
    parentId: 'phase-build',
    type: 'MODULE',
    title: 'Tools',
    sortOrder: 1,
    actionStatus: null,
    containerStatus: 'BLOCKED'
  },
  {
    ...base,
    id: 'task-tool-test',
    parentId: 'module-tools',
    type: 'TASK',
    title: 'Test tools',
    sortOrder: 0,
    actionStatus: 'BLOCKED',
    blockedReason: 'Waiting for environment',
    startedAt: null,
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
    sortOrder: 2,
    actionStatus: null,
    containerStatus: 'EMPTY'
  }
]

const aggregate: ProjectAggregateDTO = {
  project: {
    id: 'project-mini-map',
    name: 'Enterprise Support Agent',
    goal: 'Keep the project spine visible.',
    status: 'ACTIVE',
    isStarred: false,
    revision: 4,
    archivedFromStatus: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastCompletedAt: null,
    lastArchivedAt: null
  },
  nodes,
  progressPercent: 40,
  currentNode: { id: 'decision-routing', name: 'Routing policy' },
  nextNode: { id: 'task-router', name: 'Define router' },
  blockedCount: 1
}

test('projects Project, Phase, Module, Task and Decision in stable tree order', () => {
  const root = miniProjectTree(aggregate)
  assert.equal(root.type, 'PROJECT')
  assert.deepEqual(root.children.map((item) => item.id), [
    'phase-discovery',
    'phase-build',
    'phase-release'
  ])
  assert.deepEqual(root.children[1]?.children.map((item) => item.id), [
    'module-workflow',
    'module-tools'
  ])
  assert.deepEqual(root.children[1]?.children[0]?.children.map((item) => item.type), [
    'TASK',
    'DECISION'
  ])
})

test('derives the complete Current Path and compact header label', () => {
  assert.deepEqual(miniCurrentPathIds(aggregate), [
    'project-mini-map',
    'phase-build',
    'module-workflow',
    'decision-routing'
  ])
  assert.equal(miniCurrentPathLabel(aggregate), 'Build / Workflow / Routing policy')
})

test('keeps Current Path expanded and rejects attempts to collapse it', () => {
  const root = miniProjectTree(aggregate)
  const currentPath = miniCurrentPathIds(aggregate, root)
  const compactExpanded = miniDefaultExpandedIds(aggregate, 'COMPACT', root)
  const attemptedCollapse = toggleMiniExpandedNode(
    compactExpanded,
    'module-workflow',
    currentPath
  )
  const visible = visibleMiniNodeIds(root, attemptedCollapse)

  assert.deepEqual(attemptedCollapse, compactExpanded)
  assert.ok(visible.includes('decision-routing'))
})

test('allows a non-current branch to collapse without hiding Current', () => {
  const root = miniProjectTree(aggregate)
  const currentPath = miniCurrentPathIds(aggregate, root)
  const comfortableExpanded = resolveMiniExpansion(aggregate, 'COMFORTABLE', { 'phase-discovery': true })
  assert.ok(visibleMiniNodeIds(root, comfortableExpanded).includes('task-research'))

  const collapsed = toggleMiniExpandedNode(
    comfortableExpanded,
    'phase-discovery',
    currentPath
  )
  const visible = visibleMiniNodeIds(root, collapsed)
  assert.ok(!visible.includes('task-research'))
  assert.ok(visible.includes('decision-routing'))
})

test('only opens the current phase in every size without losing the global phases', () => {
  const root = miniProjectTree(aggregate)
  const compactVisible = visibleMiniNodeIds(
    root,
    miniDefaultExpandedIds(aggregate, 'COMPACT', root)
  )
  const comfortableVisible = visibleMiniNodeIds(
    root,
    miniDefaultExpandedIds(aggregate, 'COMFORTABLE', root)
  )
  const wideVisible = visibleMiniNodeIds(
    root,
    miniDefaultExpandedIds(aggregate, 'WIDE', root)
  )

  for (const visible of [compactVisible, comfortableVisible, wideVisible]) {
    assert.ok(visible.includes('phase-discovery'))
    assert.ok(visible.includes('phase-build'))
    assert.ok(visible.includes('phase-release'))
    assert.ok(visible.includes('decision-routing'))
  }
  assert.ok(!compactVisible.includes('task-research'))
  assert.ok(!comfortableVisible.includes('task-research'))
  assert.ok(!comfortableVisible.includes('task-tool-test'))
  assert.ok(!wideVisible.includes('task-tool-test'))
  assert.deepEqual(compactVisible, comfortableVisible)
  assert.deepEqual(comfortableVisible, wideVisible)
})

test('renders one spine, every domain type as metadata and no visible type labels', () => {
  const markup = renderToStaticMarkup(
    <MiniProjectMap aggregate={aggregate} sizePreset="WIDE" />
  )

  for (const type of ['MODULE', 'TASK', 'DECISION']) {
    assert.match(markup, new RegExp(`data-node-type="${type}"`))
  }
  assert.match(markup, /mini-tree-children/)
  assert.match(markup, /项目阶段主脊柱/)
  assert.match(markup, /data-node-type="PHASE"/)
  assert.doesNotMatch(markup, /mini-level-tracks/)
  assert.match(markup, /mini-tree-branch-before/)
  assert.match(markup, /mini-tree-branch-horizontal/)
  assert.match(markup, /mini-tree-connector-point/)
  assert.match(markup, /mini-current-badge">当前/)
  assert.equal((markup.match(/class="mini-phase-spine"/g) ?? []).length, 1)
  assert.doesNotMatch(markup, /mini-node-type/)
  assert.doesNotMatch(markup, /type="checkbox"/)
  assert.doesNotMatch(markup, /设为当前节点/)
})

test('renders Project name, progress and short Current Path in Mini Header', () => {
  const root = miniProjectTree(aggregate)
  const windowState: MiniWindowState = {
    isOpen: true,
    projectId: aggregate.project.id,
    alwaysOnTop: false,
    sizePreset: 'COMFORTABLE',
    contentSize: { width: 380, height: 560 },
    bounds: { x: 100, y: 100, width: 380, height: 560 }
  }
  const markup = renderToStaticMarkup(
    <MiniHeader
      aggregate={aggregate}
      root={root}
      windowState={windowState}
      isPending={false}
      onToggleAlwaysOnTop={() => undefined}
      onClose={() => undefined}
    />
  )

  assert.match(markup, /Enterprise Support Agent/)
  assert.match(markup, /40%/)
  assert.match(markup, /Workflow \/ Routing policy/)
  assert.doesNotMatch(markup, /blockedCount/)
})

test('an expandable Mini node toggles from its row body while the disclosure remains available', () => {
  const selected: string[] = []
  const toggled: string[] = []
  const tree = MiniTreeNode({
    item: miniProjectTree(aggregate).children[0]!, depth: 1,
    expandedIds: new Set(['phase-discovery']), currentPathIds: new Set(miniCurrentPathIds(aggregate)),
    currentNodeId: 'decision-routing', selectedNodeId: 'decision-routing',
    onSelect: (id) => selected.push(id), onToggle: (id) => toggled.push(id)
  })
  clickComponentButton(tree, 'mini-tree-select')
  assert.deepEqual(selected, ['phase-discovery'])
  assert.deepEqual(toggled, ['phase-discovery'])
  clickComponentButton(tree, 'mini-tree-toggle')
  assert.deepEqual(selected, ['phase-discovery'])
  assert.deepEqual(toggled, ['phase-discovery', 'phase-discovery'])
  assert.equal(aggregate.currentNode?.id, 'decision-routing')
})

test('deep Current Path and Current Phase stay visible despite stale collapse preferences', () => {
  const tree = MiniTreeNode({
    item: miniProjectTree(aggregate).children[1]!, depth: 1,
    expandedIds: new Set(miniCurrentPathIds(aggregate)), currentPathIds: new Set(miniCurrentPathIds(aggregate)),
    currentNodeId: 'decision-routing', selectedNodeId: 'phase-discovery',
    onSelect: () => assert.fail('Disclosure selected a node'), onToggle: () => assert.fail('Current Path collapsed')
  })
  clickComponentButton(tree, 'mini-tree-toggle')
  for (const size of ['COMPACT', 'COMFORTABLE', 'WIDE'] as const) {
    const expanded = resolveMiniExpansion(aggregate, size, {
      'phase-build': false, 'module-workflow': false, 'phase-discovery': false,
      'module-tools': true, 'deleted-id': true
    })
    const visible = visibleMiniNodeIds(miniProjectTree(aggregate), expanded)
    assert.ok(visible.includes('decision-routing'))
    assert.ok(!visible.includes('task-research'))
    assert.ok(visible.includes('task-tool-test'))
    assert.ok(!expanded.includes('deleted-id'))

    const reopened = resolveMiniExpansion(aggregate, size, {})
    assert.ok(visibleMiniNodeIds(miniProjectTree(aggregate), reopened).includes('decision-routing'))
  }
})

test('shows normalized Goals only on Current and its ancestors, with no placeholder', () => {
  const withGoals: ProjectAggregateDTO = {
    ...aggregate,
    nodes: aggregate.nodes.map((node) => ({ ...node, description:
      node.id === 'phase-build' ? '建立主流程' :
      node.id === 'module-workflow' ? '   ' :
      node.id === 'decision-routing' ? '明确问题\n  如何分流' : '非当前分支目标'
    }))
  }
  const goals = miniPathGoals(withGoals)
  assert.deepEqual([...goals], [['phase-build', '建立主流程'], ['decision-routing', '明确问题 如何分流']])
  const markup = renderToStaticMarkup(<MiniProjectMap aggregate={withGoals} sizePreset="WIDE" />)
  assert.equal((markup.match(/class="mini-(node|phase)-goal"/g) ?? []).length, 2)
  assert.match(markup, /明确问题 如何分流/)
  assert.doesNotMatch(markup, /非当前分支目标/)
  assert.equal(miniPathGoals({ ...withGoals, currentNode: null }).size, 0)
})

test('uses Chinese size controls and keeps the empty project readable', () => {
  const settings = renderToStaticMarkup(<MiniDisplaySettings size="COMPACT" disabled={false} onChange={() => undefined} />)
  for (const label of ['显示设置', '紧凑', '标准', '宽屏']) assert.match(settings, new RegExp(label))
  assert.doesNotMatch(settings, /Compact|Comfortable|Wide/)
  const empty = renderToStaticMarkup(<MiniProjectMap aggregate={{ ...aggregate, nodes: [], currentNode: null }} sizePreset="COMPACT" />)
  assert.match(empty, /尚未建立项目脉络/)
  assert.doesNotMatch(empty, /mini-current-badge/)
})

test('identifies the true current Phase and computes read-only action summaries', () => {
  assert.equal(miniCurrentPhase(aggregate)?.id, 'phase-build')
  assert.equal(miniCurrentPhase({ ...aggregate, currentNode: null }), null)
  const phases = miniProjectTree(aggregate).children
  assert.deepEqual(miniPhaseSummary(phases[0]!), { completed: 1, total: 1 })
  assert.deepEqual(miniPhaseSummary(phases[1]!), { completed: 0, total: 3 })
  assert.deepEqual(miniPhaseSummary(phases[2]!), { completed: 0, total: 0 })
  assert.deepEqual(miniNodeSummary(phases[1]!.children[0]!), { completed: 0, total: 2 })
  assert.deepEqual(miniNodeSummary(phases[0]!.children[0]!), { completed: 1, total: 1 })
})

test('important matter is at most the first nonempty line of current Phase notes', () => {
  const withNotes: ProjectAggregateDTO = { ...aggregate, nodes: aggregate.nodes.map(node => ({
    ...node, notes: node.id === 'phase-build' ? '\n  等待环境确认  \r\n后续备注' : '其他节点的备注'
  })) }
  assert.equal(miniImportantMatter(withNotes), '等待环境确认')
  assert.equal(miniImportantMatter({ ...withNotes, currentNode: null }), null)
  assert.equal(miniImportantMatter(aggregate), null)
  const markup = renderToStaticMarkup(<MiniProjectMap aggregate={withNotes} sizePreset="COMPACT" />)
  assert.equal((markup.match(/aria-label="重要事项"/g) ?? []).length, 1)
  assert.match(markup, /等待环境确认/)
  assert.doesNotMatch(markup, /后续备注|其他节点的备注/)
})

test('fixed display lanes follow real depth and clamp only beyond level 4', () => {
  const phase = miniProjectTree(aggregate).children[1]!
  const module = phase.children[0]!
  assert.equal(miniNodeLane(phase, 1), 0)
  assert.equal(miniNodeLane(module, 2), 1)
  assert.equal(miniNodeLane(module, 3), 2)
  assert.equal(miniNodeLane(module, 5), 4)
  assert.equal(miniNodeLane(module, 7), 4)
  assert.equal(miniNodeLane(module.children[0]!, 3), 2)
  assert.equal(miniNodeLane(module.children[1]!, 8), 4)
  assert.equal(module.type, 'MODULE')
  assert.equal(module.children[1]?.type, 'DECISION')
})

test('single-child branches render only the real parent-child elbow with no empty tracks', () => {
  const task = miniProjectTree(aggregate).children[0]!.children[0]!
  const markup = renderToStaticMarkup(
    <MiniTreeNode item={task} depth={2} isLastVisibleSibling
      expandedIds={new Set()} currentPathIds={new Set()}
      currentNodeId={null} selectedNodeId={null}
      onSelect={() => undefined} onToggle={() => undefined} />
  )

  assert.equal((markup.match(/mini-tree-branch-before/g) ?? []).length, 1)
  assert.equal((markup.match(/mini-tree-branch-horizontal/g) ?? []).length, 1)
  assert.doesNotMatch(markup, /mini-tree-branch-after|mini-level-tracks/)
  assert.match(markup, /data-node-lane="1"/)
})

test('visible sibling geometry terminates the ancestor line on the last node', () => {
  const first = miniProjectTree(aggregate).children[1]!.children[0]!
  const continuing = miniNodeGeometry(first, 2, false)
  const terminating = miniNodeGeometry(first, 2, true)

  assert.deepEqual(
    { nodeX: continuing.nodeX, parentX: continuing.parentX, continuesAfter: continuing.continuesAfter },
    { nodeX: 17, parentX: 0, continuesAfter: true }
  )
  assert.deepEqual(
    { nodeX: terminating.nodeX, parentX: terminating.parentX, continuesAfter: terminating.continuesAfter },
    { nodeX: 17, parentX: 0, continuesAfter: false }
  )
})

test('depth-4 lanes and status points keep fixed centers across done, current and todo', () => {
  const source = miniProjectTree(aggregate).children[1]!.children[0]!.children[0]!
  const statuses = ['COMPLETED', 'IN_PROGRESS', 'NOT_STARTED'] as const
  const points = statuses.map((status) => miniStatusPointGeometry({ ...source, status }))

  assert.deepEqual(points[0], points[1])
  assert.deepEqual(points[1], points[2])
  assert.deepEqual(points[0], { size: 8, offsetTop: 4, centerX: 5, centerY: 14 })
  assert.deepEqual([2, 3, 4, 5].map((depth) => miniNodeGeometry(source, depth, true).nodeX), [17, 34, 51, 68])
})

test('Current Path styling reuses the same data-driven branches without adding tracks', () => {
  const item = miniProjectTree(aggregate).children[1]!.children[0]!
  const render = (currentPathIds: ReadonlySet<string>) => renderToStaticMarkup(
    <MiniTreeNode item={item} depth={2} isLastVisibleSibling={false}
      expandedIds={new Set([item.id])} currentPathIds={currentPathIds}
      currentNodeId="decision-routing" selectedNodeId={null}
      onSelect={() => undefined} onToggle={() => undefined} />
  )
  const regular = render(new Set())
  const current = render(new Set([item.id, 'decision-routing']))

  assert.equal((regular.match(/mini-tree-branch-(?:before|after|horizontal)/g) ?? []).length,
    (current.match(/mini-tree-branch-(?:before|after|horizontal)/g) ?? []).length)
  assert.doesNotMatch(current, /mini-level-tracks/)
  assert.match(current, /is-current-path/)
})

test('an expandable Phase toggles from its full row body and from the disclosure', () => {
  const selected: string[] = [], toggled: string[] = []
  const tree = MiniPhaseSpine({
    phases: miniProjectTree(aggregate).children, currentPhaseId: 'phase-build',
    selectedNodeId: 'decision-routing', expandedIds: new Set(['phase-build']),
    currentPathIds: new Set(miniCurrentPathIds(aggregate)), currentNodeId: 'decision-routing',
    goals: miniPathGoals(aggregate), importantMatter: null,
    onSelect: id => selected.push(id), onToggle: id => toggled.push(id)
  })
  clickComponentButton(tree, 'mini-phase-select')
  assert.deepEqual(selected, ['phase-discovery'])
  assert.deepEqual(toggled, ['phase-discovery'])
  clickComponentButton(tree, 'mini-phase-toggle')
  assert.deepEqual(selected, ['phase-discovery'])
  assert.deepEqual(toggled, ['phase-discovery', 'phase-discovery'])
  assert.equal(aggregate.currentNode?.id, 'decision-routing')
})

test('Current Phase and deep done nodes use the shared centered vector icon system', () => {
  const phaseMarkup = renderToStaticMarkup(<MiniPhaseSpine
    phases={miniProjectTree(aggregate).children} currentPhaseId="phase-build"
    selectedNodeId="phase-discovery" expandedIds={new Set(['phase-build'])}
    currentPathIds={new Set(miniCurrentPathIds(aggregate))} currentNodeId="decision-routing"
    goals={miniPathGoals(aggregate)} importantMatter={null}
    onSelect={() => undefined} onToggle={() => undefined} />)
  const completed = miniProjectTree(aggregate).children[0]!.children[0]!
  const deepDoneMarkup = renderToStaticMarkup(<MiniTreeNode
    item={{ ...completed, status: 'COMPLETED' }} depth={4} isLastVisibleSibling
    expandedIds={new Set()} currentPathIds={new Set()} currentNodeId={null}
    selectedNodeId={null} onSelect={() => undefined} onToggle={() => undefined} />)

  assert.match(phaseMarkup, /is-current-phase/)
  assert.match(phaseMarkup, /mini-phase-point-slot/)
  assert.match(phaseMarkup, /mini-done-glyph/)
  assert.match(deepDoneMarkup, /mini-node-status is-done/)
  assert.match(deepDoneMarkup, /mini-done-glyph/)
  assert.doesNotMatch(deepDoneMarkup, />✓</)
})

test('retains every deep Current ancestor even with stale collapsed preferences', () => {
  const phase = aggregate.nodes.find(node => node.type === 'PHASE')!
  const module = aggregate.nodes.find(node => node.type === 'MODULE')!
  const task = aggregate.nodes.find(node => node.type === 'TASK')!
  const deepNodes: NodeDTO[] = [{ ...phase, id: 'deep-phase' }]
  for (let depth = 2; depth <= 7; depth++) {
    deepNodes.push({ ...module, id: `deep-${depth}`, parentId: depth === 2 ? 'deep-phase' : `deep-${depth - 1}` })
  }
  deepNodes.push({ ...task, id: 'deep-current', parentId: 'deep-7', actionStatus: 'IN_PROGRESS' })
  const deep: ProjectAggregateDTO = { ...aggregate, nodes: deepNodes, currentNode: { id: 'deep-current', name: task.title } }
  for (const size of ['COMPACT', 'COMFORTABLE', 'WIDE'] as const) {
    const folded = resolveMiniExpansion(deep, size, { 'deep-phase': false, 'deep-7': false })
    assert.ok(visibleMiniNodeIds(miniProjectTree(deep), folded).includes('deep-current'))
    const expanded = resolveMiniExpansion(deep, size, { 'deep-7': false })
    const visible = visibleMiniNodeIds(miniProjectTree(deep), expanded)
    for (const node of deepNodes) assert.ok(visible.includes(node.id))
    const markup = renderToStaticMarkup(<MiniProjectMap aggregate={deep} sizePreset={size} />)
    assert.match(markup, /data-node-depth="8"/)
    assert.match(markup, /aria-current="step"/)
  }
})

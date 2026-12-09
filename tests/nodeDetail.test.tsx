import assert from 'node:assert/strict'
import { test } from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { NodeDetailPanel } from '../src/features/node-detail/NodeDetailPanel'
import type { NodeDTO } from '../src/models/node'

const timestamp = Date.UTC(2026, 8, 15, 12, 0, 0)

const node: NodeDTO = {
  id: 'task-detail',
  projectId: 'project-detail',
  parentId: 'module-detail',
  type: 'TASK',
  title: '实现 Node Detail',
  description: '让节点承载必要上下文。',
  checklistItems: [
    {
      id: 'check-1',
      title: '规格完成',
      isCompleted: true,
      createdAt: timestamp,
      updatedAt: timestamp
    },
    {
      id: 'check-2',
      title: '交互验收',
      isCompleted: false,
      createdAt: timestamp,
      updatedAt: timestamp
    }
  ],
  outputs: [
    {
      id: 'output-1',
      title: 'Node Detail Panel',
      createdAt: timestamp,
      updatedAt: timestamp
    }
  ],
  definitionOfDone: 'Tree 与 Canvas 选择均可打开详情。',
  notes: '保持纯文本。',
  sortOrder: 0,
  createdAt: timestamp,
  updatedAt: timestamp,
  actionStatus: 'IN_PROGRESS',
  blockedReason: null,
  startedAt: timestamp,
  completedAt: null,
  decisionResult: null,
  decisionResultUpdatedAt: null,
  containerStatus: null
}

test('renders every Node Detail information section from the shared Node DTO', () => {
  const markup = renderToStaticMarkup(
    <NodeDetailPanel
      node={node}
      currentNodeId={node.id}
      currentNodeName={node.title}
      isSubmitting={false}
      error={null}
      onClearError={() => undefined}
      onSubmit={async () => true}
    />
  )

  for (const label of [
    '基础信息',
    '目标',
    '任务清单',
    '关键产出',
    '完成标准',
    '备注'
  ]) {
    assert.match(markup, new RegExp(`>${label}<`))
  }

  for (const value of [
    '实现 Node Detail',
    '让节点承载必要上下文。',
    '规格完成',
    '交互验收',
    'Node Detail Panel',
    'Tree 与 Canvas 选择均可打开详情。',
    '保持纯文本。'
  ]) {
    assert.match(markup, new RegExp(value))
  }

  assert.match(markup, /1\/2/)
  assert.match(markup, /is-completed/)
})

test('omits repeated empty detail sections and keeps one lightweight editing cue', () => {
  const emptyNode: NodeDTO = {
    ...node,
    id: 'task-empty-detail',
    title: '尚未补充详情的节点',
    description: null,
    checklistItems: [],
    outputs: [],
    definitionOfDone: null,
    notes: null
  }
  const markup = renderToStaticMarkup(
    <NodeDetailPanel
      node={emptyNode}
      currentNodeId={null}
      currentNodeName={null}
      isSubmitting={false}
      error={null}
      onClearError={() => undefined}
      onSubmit={async () => true}
    />
  )

  assert.match(markup, /还没有补充说明，可通过“编辑详情”添加。/)
  assert.doesNotMatch(markup, /尚未设置目标|暂无清单任务|暂无产出|尚未定义完成标准|暂无备注/)
  for (const label of ['目标', '任务清单', '关键产出', '完成标准', '备注']) {
    assert.doesNotMatch(markup, new RegExp(`>${label}<`))
  }
})

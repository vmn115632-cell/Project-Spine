import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { largeWorkshopBlueprint, rehearsalTask } from './fixtures/workshopBlueprint'
import test from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { ProjectService } from '../electron/application/projectService'
import { FrameworkBuilderService } from '../electron/application/frameworkBuilderService'
import { InMemoryProjectRepository } from '../electron/storage/inMemoryProjectRepository'
import { BlueprintPreview } from '../src/features/blueprint-import/BlueprintPreview'
import { ProjectBlueprintImportDialog } from '../src/features/blueprint-import/ProjectBlueprintImportDialog'
import { ResizableWorkspace } from '../src/features/framework-builder/ResizableWorkspace'
import { MiniPhaseSpine } from '../src/features/mini-mode/MiniPhaseSpine'
import { MiniProjectMap } from '../src/features/mini-mode/MiniProjectMap'
import {
  miniCurrentPathIds,
  miniCurrentPhase,
  miniImportantMatter,
  miniPathGoals,
  miniProjectTree
} from '../src/features/mini-mode/miniMapModel'
import {
  parseProjectBlueprintJson,
  validateProjectBlueprint,
  type ProjectSpineBlueprintV01
} from '../src/models/blueprint'

const validBlueprint: ProjectSpineBlueprintV01 = {
  schemaVersion: '0.1',
  project: { name: '导入规范验证', description: '验证正式导入契约。' },
  nodes: [{
    id: 'phase-design', title: '方案设计', type: 'phase', goal: '确认方案边界', children: [{
      id: 'module-flow', title: '主流程', type: 'module', goal: '建立主路径', children: [{
        id: 'task-verify', title: '验证路径', type: 'task', goal: '确认路径有效', status: 'doing',
        tasks: [{ title: '覆盖边界', isCompleted: true }], outputs: ['验证记录'],
        definitionOfDone: '路径通过验证', notes: '保留必要上下文', children: []
      }]
    }]
  }]
}

test('parses and normalizes Project Spine Blueprint V0.1 without a second domain model', () => {
  const result = parseProjectBlueprintJson(JSON.stringify(validBlueprint))
  assert.equal(result.errors.length, 0)
  assert.equal(result.warnings.length, 0)
  assert.deepEqual(result.stats, { nodeCount: 3, phaseCount: 1, maxDepth: 3, missingGoalCount: 0 })
  assert.equal(result.blueprint?.nodes[0]?.children[0]?.children[0]?.status, 'doing')
})

test('reports JSON parse errors and invalid children structures', () => {
  const parseIssue = parseProjectBlueprintJson('{').errors[0]
  assert.equal(parseIssue?.code, 'JSON_PARSE_ERROR')
  assert.equal(parseIssue?.message, 'JSON 格式不正确，请检查逗号、引号和括号。')
  assert.doesNotMatch(parseIssue?.message ?? '', /position|line|column/i)
  const result = validateProjectBlueprint({
    schemaVersion: '0.1', project: { name: '结构错误' },
    nodes: [{ title: '阶段', type: 'phase', children: {} }]
  })
  assert.ok(result.errors.some((issue) => issue.code === 'CHILDREN_INVALID'))
  assert.equal(result.blueprint, null)
})

test('shows an actionable parse error before validation summaries', () => {
  const result = parseProjectBlueprintJson('{ invalid json')
  const preview = renderToStaticMarkup(<BlueprintPreview result={result} />)
  const errorIndex = preview.indexOf('JSON 格式不正确')
  const summaryIndex = preview.indexOf('0 个节点')

  assert.ok(errorIndex >= 0)
  assert.ok(summaryIndex > errorIndex)
  assert.doesNotMatch(preview, /层级合法|节点类型合法/)
})

test('rejects invalid types, illegal hierarchy and leaf children', () => {
  const result = validateProjectBlueprint({
    schemaVersion: '0.1', project: { name: '层级校验' }, nodes: [
      { title: '顶层任务', type: 'task', children: [] },
      { title: '阶段', type: 'phase', children: [
        { title: '未知', type: 'milestone', children: [] },
        { title: '任务', type: 'task', children: [{ title: '非法子任务', type: 'task' }] }
      ] }
    ]
  })
  for (const code of ['HIERARCHY_INVALID', 'NODE_TYPE_INVALID', 'LEAF_CHILDREN_FORBIDDEN']) {
    assert.ok(result.errors.some((issue) => issue.code === code), code)
  }
})

test('rejects duplicate or invalid blueprint identity and non-unique Current', () => {
  const result = validateProjectBlueprint({
    schemaVersion: '0.1', project: { name: '身份校验' }, nodes: [{
      id: 'bad id', title: '阶段一', type: 'phase', children: [
        { id: 'same', title: '任务一', type: 'task', status: 'doing' },
        { id: 'same', title: '任务二', type: 'task', status: 'doing' }
      ]
    }]
  })
  for (const code of ['IDENTITY_INVALID', 'IDENTITY_DUPLICATE', 'CURRENT_NOT_UNIQUE']) {
    assert.ok(result.errors.some((issue) => issue.code === code), code)
  }
})

test('keeps missing Goal as warnings while enforcing status-specific fields', () => {
  const warning = validateProjectBlueprint({
    schemaVersion: '0.1', project: { name: '警告校验' },
    nodes: [{ title: '阶段', type: 'phase', children: [{ title: '任务', type: 'task' }] }]
  })
  assert.equal(warning.errors.length, 0)
  assert.equal(warning.stats.missingGoalCount, 2)
  assert.ok(warning.warnings.some((issue) => issue.code === 'NODE_GOAL_MISSING'))

  const invalid = validateProjectBlueprint({
    schemaVersion: '0.1', project: { name: '状态校验' }, nodes: [{
      title: '阶段', type: 'phase', status: 'done', children: [
        { title: '阻塞任务', type: 'task', status: 'blocked' },
        { title: '完成决策', type: 'decision', status: 'done' }
      ]
    }]
  })
  for (const code of ['CONTAINER_STATUS_FORBIDDEN', 'BLOCKED_REASON_REQUIRED', 'DECISION_RESULT_REQUIRED']) {
    assert.ok(invalid.errors.some((issue) => issue.code === code), code)
  }
})

test('imports a validated Blueprint with one aggregate save and complete domain projection', async () => {
  const repository = new InMemoryProjectRepository()
  const service = new ProjectService(repository)
  const summary = await service.importBlueprint({ blueprint: validBlueprint })
  const projects = await repository.list()
  const nodes = await repository.listNodes(summary.id)

  assert.equal(projects.length, 1)
  assert.equal(nodes.length, 3)
  assert.equal(summary.currentNode?.name, '验证路径')
  assert.equal(nodes.find((node) => node.title === '主流程')?.parentId, nodes.find((node) => node.title === '方案设计')?.id)
  const task = nodes.find((node) => node.title === '验证路径')
  assert.equal(task?.checklistItems[0]?.title, '覆盖边界')
  assert.equal(task?.outputs[0]?.title, '验证记录')
})

test('invalid import fails before Repository mutation', async () => {
  const repository = new InMemoryProjectRepository()
  const service = new ProjectService(repository)
  const invalid = { ...validBlueprint, nodes: [{ title: '非法顶层任务', type: 'task', children: [] }] }
  await assert.rejects(() => service.importBlueprint({ blueprint: invalid as ProjectSpineBlueprintV01 }), /Blueprint 无效/)
  assert.equal((await repository.list()).length, 0)
  assert.equal((await repository.listAllNodes()).length, 0)
})

test('renders explicit preview, validation, import confirmation and resizable editor semantics', () => {
  const result = validateProjectBlueprint(validBlueprint)
  const preview = renderToStaticMarkup(<BlueprintPreview result={result} />)
  assert.match(preview, /导入规范验证/)
  assert.match(preview, /3 个节点/)
  assert.match(preview, /方案设计[\s\S]*主流程[\s\S]*验证路径/)

  const dialog = renderToStaticMarkup(
    <ProjectBlueprintImportDialog isSubmitting={false} submitError={null}
      onClearError={() => undefined} onCancel={() => undefined} onSubmit={async () => true} />
  )
  assert.match(dialog, /粘贴 JSON/)
  assert.match(dialog, /选择 \.json 文件/)
  assert.match(dialog, /脉络 JSON/)
  assert.match(dialog, /确认导入/)
  assert.match(dialog, /disabled=""/)

  const workspace = renderToStaticMarkup(
    <ResizableWorkspace structure={<div>Project Structure</div>} detail={<div>Node Workspace</div>} detailCollapsed={false} />
  )
  assert.match(workspace, /role="separator"/)
  assert.match(workspace, /aria-valuemin="40"/)
  assert.match(workspace, /aria-valuemax="70"/)
  assert.match(workspace, /--structure-width:60%/)
})

test('imports the public example from a clean checkout', () => {
  const example = resolve('examples', 'community-workshop.blueprint.json')
  const result = parseProjectBlueprintJson(readFileSync(example, 'utf8'))
  assert.equal(result.errors.length, 0)
  assert.equal(result.blueprint?.project.name, 'Community repair workshop')
})

test('validates and projects a synthetic 97-node workshop Blueprint', async () => {
  const result = parseProjectBlueprintJson(JSON.stringify(largeWorkshopBlueprint))
  assert.equal(result.errors.length, 0)
  assert.deepEqual(
    { nodeCount: result.stats.nodeCount, phaseCount: result.stats.phaseCount, maxDepth: result.stats.maxDepth },
    { nodeCount: 97, phaseCount: 9, maxDepth: 4 }
  )
  assert.ok(result.blueprint)

  const repository = new InMemoryProjectRepository()
  const projectService = new ProjectService(repository)
  const summary = await projectService.importBlueprint({ blueprint: result.blueprint! })
  const aggregate = await new FrameworkBuilderService(repository).getProjectAggregate(summary.id)
  assert.equal(aggregate.nodes.length, 97)
  assert.equal(aggregate.currentNode?.name, rehearsalTask)

  const markup = renderToStaticMarkup(
    <MiniProjectMap aggregate={aggregate} sizePreset="COMFORTABLE" />
  )
  assert.match(markup, /mini-map__scroll/)
  assert.equal((markup.match(/data-node-type="PHASE"/g) ?? []).length, 9)
  assert.match(markup, /Rehearsal checklist[\s\S]*Run the workshop rehearsal/)

  const tree = miniProjectTree(aggregate)
  const allExpandedMarkup = renderToStaticMarkup(
    <MiniPhaseSpine
      phases={tree.children}
      currentPhaseId={miniCurrentPhase(aggregate, tree)?.id ?? null}
      selectedNodeId={aggregate.currentNode?.id ?? null}
      expandedIds={new Set(aggregate.nodes.map((node) => node.id))}
      currentPathIds={new Set(miniCurrentPathIds(aggregate, tree))}
      currentNodeId={aggregate.currentNode?.id ?? null}
      goals={miniPathGoals(aggregate)}
      importantMatter={miniImportantMatter(aggregate)}
      onSelect={() => undefined}
      onToggle={() => undefined}
    />
  )
  assert.equal((allExpandedMarkup.match(/data-node-type="PHASE"/g) ?? []).length, 9)
  assert.equal((allExpandedMarkup.match(/class="mini-tree-node/g) ?? []).length, 88)
  assert.doesNotMatch(allExpandedMarkup, /mini-level-tracks/)
})

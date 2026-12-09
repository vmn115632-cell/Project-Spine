import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { DeleteProjectDialog } from '../src/features/project-hub/DeleteProjectDialog'
import { EditProjectDialog, validateProjectDetails } from '../src/features/project-hub/EditProjectDialog'
import type { ProjectSummaryDTO } from '../src/models/project'

const project: ProjectSummaryDTO = {
  id: 'project-1', name: 'Project Spine 产品开发', goal: '产品描述', status: 'ACTIVE',
  isStarred: false, revision: 8, archivedFromStatus: null, createdAt: 1, updatedAt: 2,
  lastCompletedAt: null, lastArchivedAt: null, nodeCount: 97, progressPercent: 78,
  currentNode: { id: 'task-1', name: '当前任务' }, nextNode: null, blockedCount: 1
}

test('validates editable project basics with the frozen V0.2 limits', () => {
  assert.deepEqual(validateProjectDetails('   ', ''), { name: '请输入项目名称。' })
  assert.deepEqual(validateProjectDetails('x'.repeat(81), ''), { name: '项目名称不能超过 80 个字符。' })
  assert.deepEqual(validateProjectDetails('有效名称', 'x'.repeat(501)), { goal: '项目描述不能超过 500 个字符。' })
  assert.deepEqual(validateProjectDetails('  有效名称  ', ''), {})
})

test('renders a compact edit dialog with primary save and a separated danger zone', () => {
  const markup = renderToStaticMarkup(
    <EditProjectDialog project={project} isSubmitting={false} submitError={null}
      onCancel={() => undefined} onSubmit={async () => true} onDelete={() => undefined} />
  )
  assert.match(markup, /编辑项目/)
  assert.match(markup, /Project Spine 产品开发/)
  assert.match(markup, /产品描述/)
  assert.match(markup, /保存修改/)
  assert.match(markup, /危险操作/)
  assert.match(markup, /删除该项目及其所有节点/)
})

test('renders deletion as an independent confirmation with backup disclosure', () => {
  const markup = renderToStaticMarkup(
    <DeleteProjectDialog project={project} isSubmitting={false} submitError={null}
      onCancel={() => undefined} onConfirm={async () => undefined} />
  )
  assert.match(markup, /删除项目？/)
  assert.match(markup, /Project Spine 产品开发/)
  assert.match(markup, /97 个节点/)
  assert.match(markup, /保护备份/)
  assert.equal((markup.match(/button--danger-solid/g) ?? []).length, 1)
})

import { useEffect, useState, type FormEvent } from 'react'

import type { ActionStatus, NodeDTO, UpdateNodeInput } from '../../models/node'
import {
  actionStatusOptions,
  nodeStatusLabel,
  nodeTypeLabel
} from '../framework-builder/nodePresentation'
import { OutputList, type OutputDraftItem } from './OutputList'
import { TaskChecklist, type ChecklistDraftItem } from './TaskChecklist'

type NodeDetailUpdate = Omit<
  UpdateNodeInput,
  'projectId' | 'expectedRevision' | 'nodeId'
>

interface NodeDetailPanelProps {
  node: NodeDTO
  currentNodeId: string | null
  currentNodeName: string | null
  isSubmitting: boolean
  error: string | null
  onClearError: () => void
  onSubmit: (input: NodeDetailUpdate) => Promise<boolean>
}

function isActionNode(node: NodeDTO): node is Extract<NodeDTO, { type: 'TASK' | 'DECISION' }> {
  return node.type === 'TASK' || node.type === 'DECISION'
}

function checklistDraft(node: NodeDTO): ChecklistDraftItem[] {
  return node.checklistItems.map((item) => ({
    key: item.id,
    id: item.id,
    title: item.title,
    isCompleted: item.isCompleted
  }))
}

function outputDraft(node: NodeDTO): OutputDraftItem[] {
  return node.outputs.map((item) => ({ key: item.id, id: item.id, title: item.title }))
}

export function NodeDetailPanel({
  node,
  currentNodeId,
  currentNodeName,
  isSubmitting,
  error,
  onClearError,
  onSubmit
}: NodeDetailPanelProps): React.JSX.Element {
  const actionNode = isActionNode(node) ? node : null
  const [isEditing, setIsEditing] = useState(false)
  const [title, setTitle] = useState(node.title)
  const [status, setStatus] = useState<ActionStatus | null>(actionNode?.actionStatus ?? null)
  const [blockedReason, setBlockedReason] = useState(actionNode?.blockedReason ?? '')
  const [decisionResult, setDecisionResult] = useState(
    actionNode?.type === 'DECISION' ? actionNode.decisionResult ?? '' : ''
  )
  const [goal, setGoal] = useState(node.description ?? '')
  const [checklistItems, setChecklistItems] = useState(() => checklistDraft(node))
  const [outputs, setOutputs] = useState(() => outputDraft(node))
  const [definitionOfDone, setDefinitionOfDone] = useState(node.definitionOfDone ?? '')
  const [notes, setNotes] = useState(node.notes ?? '')
  const [validationError, setValidationError] = useState<string | null>(null)

  const resetDraft = (): void => {
    const nextActionNode = isActionNode(node) ? node : null
    setTitle(node.title)
    setStatus(nextActionNode?.actionStatus ?? null)
    setBlockedReason(nextActionNode?.blockedReason ?? '')
    setDecisionResult(nextActionNode?.type === 'DECISION' ? nextActionNode.decisionResult ?? '' : '')
    setGoal(node.description ?? '')
    setChecklistItems(checklistDraft(node))
    setOutputs(outputDraft(node))
    setDefinitionOfDone(node.definitionOfDone ?? '')
    setNotes(node.notes ?? '')
    setValidationError(null)
  }

  useEffect(() => {
    resetDraft()
    setIsEditing(false)
  }, [node.id, node.updatedAt])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const normalizedTitle = title.trim()
    if (!normalizedTitle || normalizedTitle.length > 120) {
      setValidationError(
        normalizedTitle ? '节点名称不能超过 120 个字符。' : '请输入节点名称。'
      )
      return
    }
    if (goal.trim().length > 1000) {
      setValidationError('目标不能超过 1000 个字符。')
      return
    }
    if (definitionOfDone.trim().length > 2000) {
      setValidationError('完成标准不能超过 2000 个字符。')
      return
    }
    if (notes.trim().length > 5000) {
      setValidationError('备注不能超过 5000 个字符。')
      return
    }
    if (checklistItems.some((item) => !item.title.trim() || item.title.trim().length > 200)) {
      setValidationError('清单任务不能为空且不能超过 200 个字符。')
      return
    }
    if (outputs.some((item) => !item.title.trim() || item.title.trim().length > 500)) {
      setValidationError('产出不能为空且不能超过 500 个字符。')
      return
    }
    if (status === 'BLOCKED' && !blockedReason.trim()) {
      setValidationError('阻塞原因不能为空。')
      return
    }
    if (node.type === 'DECISION' && status === 'COMPLETED' && !decisionResult.trim()) {
      setValidationError('决策结果不能为空。')
      return
    }

    let replaceCurrentNode = false
    if (status === 'IN_PROGRESS' && currentNodeId && currentNodeId !== node.id) {
      replaceCurrentNode = window.confirm(
        `当前节点是“${currentNodeName ?? '未命名节点'}”。是否停止它并将“${node.title}”设为当前节点？`
      )
      if (!replaceCurrentNode) return
    }

    const success = await onSubmit({
      title,
      description: goal,
      checklistItems: checklistItems.map((item) => ({
        id: item.id,
        title: item.title,
        isCompleted: item.isCompleted
      })),
      outputs: outputs.map((item) => ({ id: item.id, title: item.title })),
      definitionOfDone,
      notes,
      actionStatus: status ?? undefined,
      blockedReason: status === 'BLOCKED' ? blockedReason : undefined,
      decisionResult:
        node.type === 'DECISION' && status === 'COMPLETED' ? decisionResult : undefined,
      replaceCurrentNode
    })
    if (success) setIsEditing(false)
  }

  const completedChecklistCount = node.checklistItems.filter((item) => item.isCompleted).length
  const displayStatus = actionNode?.actionStatus ?? node.containerStatus ?? 'EMPTY'
  const hasAdditionalDetails = Boolean(
    node.description
    || node.checklistItems.length
    || node.outputs.length
    || node.definitionOfDone
    || node.notes
  )

  if (isEditing) {
    return (
      <aside className="node-detail-panel" aria-labelledby="node-detail-title">
        <form className="node-detail-form" onSubmit={handleSubmit} noValidate>
          <div className="node-detail-panel__heading">
            <div>
              <p className="eyebrow">节点详情</p>
              <h2 id="node-detail-title">编辑详细信息</h2>
            </div>
          </div>

          <section className="node-detail-section" aria-labelledby="detail-basic-edit">
            <h3 id="detail-basic-edit">基础信息</h3>
            <label className="field">
              <span>名称</span>
              <input value={title} maxLength={121} disabled={isSubmitting} onChange={(event) => setTitle(event.target.value)} />
              <span className="field__counter">{title.length}/120</span>
            </label>
            <label className="field">
              <span>类型</span>
              <input value={nodeTypeLabel[node.type]} disabled readOnly />
              <span className="field__hint">节点类型创建后不可更改。</span>
            </label>
            {actionNode ? (
              <label className="field">
                <span>状态</span>
                <select value={status ?? actionNode.actionStatus} disabled={isSubmitting} onChange={(event) => setStatus(event.target.value as ActionStatus)}>
                  {actionStatusOptions(actionNode.actionStatus).map((value) => (
                    <option key={value} value={value}>{nodeStatusLabel[value]}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="field">
                <span>状态</span>
                <input value={nodeStatusLabel[displayStatus]} disabled readOnly />
                <span className="field__hint">阶段与模块的状态由后代行动节点计算。</span>
              </label>
            )}
            {status === 'BLOCKED' && (
              <label className="field">
                <span>阻塞原因</span>
                <textarea value={blockedReason} maxLength={501} rows={3} disabled={isSubmitting} onChange={(event) => setBlockedReason(event.target.value)} />
              </label>
            )}
            {node.type === 'DECISION' && status === 'COMPLETED' && (
              <label className="field">
                <span>决策结果</span>
                <textarea value={decisionResult} maxLength={1001} rows={3} disabled={isSubmitting} onChange={(event) => setDecisionResult(event.target.value)} />
              </label>
            )}
          </section>

          <section className="node-detail-section" aria-labelledby="detail-goal-edit">
            <h3 id="detail-goal-edit">目标</h3>
            <label className="field field--compact">
              <span className="sr-only">目标</span>
              <textarea value={goal} maxLength={1001} rows={4} disabled={isSubmitting} placeholder="这个节点要达成什么？" onChange={(event) => setGoal(event.target.value)} />
              <span className="field__counter">{goal.length}/1000</span>
            </label>
          </section>

          <section className="node-detail-section" aria-labelledby="detail-tasks-edit">
            <h3 id="detail-tasks-edit">任务清单</h3>
            <TaskChecklist items={checklistItems} isEditing disabled={isSubmitting} onChange={setChecklistItems} />
          </section>

          <section className="node-detail-section" aria-labelledby="detail-outputs-edit">
            <h3 id="detail-outputs-edit">关键产出</h3>
            <OutputList items={outputs} isEditing disabled={isSubmitting} onChange={setOutputs} />
          </section>

          <section className="node-detail-section" aria-labelledby="detail-dod-edit">
            <h3 id="detail-dod-edit">完成标准</h3>
            <label className="field field--compact">
              <span className="sr-only">完成标准</span>
              <textarea value={definitionOfDone} maxLength={2001} rows={4} disabled={isSubmitting} placeholder="满足哪些条件才算完成？" onChange={(event) => setDefinitionOfDone(event.target.value)} />
              <span className="field__counter">{definitionOfDone.length}/2000</span>
            </label>
          </section>

          <section className="node-detail-section" aria-labelledby="detail-notes-edit">
            <h3 id="detail-notes-edit">备注</h3>
            <label className="field field--compact">
              <span className="sr-only">备注</span>
              <textarea value={notes} maxLength={5001} rows={5} disabled={isSubmitting} placeholder="记录必要的上下文。" onChange={(event) => setNotes(event.target.value)} />
              <span className="field__counter">{notes.length}/5000</span>
            </label>
          </section>

          {validationError && <p className="form-error" role="alert">{validationError}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="node-detail-form__actions">
            <button type="button" className="button button--secondary" disabled={isSubmitting} onClick={() => { resetDraft(); setIsEditing(false); onClearError() }}>取消</button>
            <button type="submit" className="button button--primary" disabled={isSubmitting}>{isSubmitting ? '保存中…' : '保存详情'}</button>
          </div>
        </form>
      </aside>
    )
  }

  return (
    <aside className="node-detail-panel" aria-labelledby="node-detail-title">
      <div className="node-detail-panel__heading">
        <div>
          <p className="eyebrow">节点详情</p>
          <h2 id="node-detail-title">{node.title}</h2>
        </div>
        <button type="button" className="button button--secondary node-detail-panel__edit" onClick={() => { resetDraft(); onClearError(); setIsEditing(true) }}>
          编辑详情
        </button>
      </div>

      <section className="node-detail-section" aria-labelledby="detail-basic-view">
        <h3 id="detail-basic-view">基础信息</h3>
        <dl className="node-detail-meta">
          <div><dt>名称</dt><dd>{node.title}</dd></div>
          <div><dt>类型</dt><dd>{nodeTypeLabel[node.type]}</dd></div>
          <div><dt>状态</dt><dd>{nodeStatusLabel[displayStatus]}</dd></div>
        </dl>
        {actionNode?.blockedReason && <p className="node-detail__callout">阻塞原因：{actionNode.blockedReason}</p>}
        {actionNode?.type === 'DECISION' && actionNode.decisionResult && <p className="node-detail__callout">决策结果：{actionNode.decisionResult}</p>}
      </section>

      {node.description && (
        <section className="node-detail-section" aria-labelledby="detail-goal-view">
          <h3 id="detail-goal-view">目标</h3>
          <p className="node-detail__text">{node.description}</p>
        </section>
      )}

      {node.checklistItems.length > 0 && (
        <section className="node-detail-section" aria-labelledby="detail-tasks-view">
          <div className="node-detail-section__title"><h3 id="detail-tasks-view">任务清单</h3><span>{completedChecklistCount}/{node.checklistItems.length}</span></div>
          <TaskChecklist items={checklistDraft(node)} isEditing={false} />
        </section>
      )}

      {node.outputs.length > 0 && (
        <section className="node-detail-section" aria-labelledby="detail-outputs-view">
          <h3 id="detail-outputs-view">关键产出</h3>
          <OutputList items={outputDraft(node)} isEditing={false} />
        </section>
      )}

      {node.definitionOfDone && (
        <section className="node-detail-section" aria-labelledby="detail-dod-view">
          <h3 id="detail-dod-view">完成标准</h3>
          <p className="node-detail__text">{node.definitionOfDone}</p>
        </section>
      )}

      {node.notes && (
        <section className="node-detail-section" aria-labelledby="detail-notes-view">
          <h3 id="detail-notes-view">备注</h3>
          <p className="node-detail__text">{node.notes}</p>
        </section>
      )}

      {!hasAdditionalDetails && (
        <p className="node-detail__empty-summary">还没有补充说明，可通过“编辑详情”添加。</p>
      )}
    </aside>
  )
}

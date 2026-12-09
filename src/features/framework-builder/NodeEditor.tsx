import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'

import type { ActionStatus, NodeDTO, UpdateNodeInput } from '../../models/node'
import { actionStatusOptions, nodeStatusLabel, nodeTypeLabel } from './nodePresentation'

interface NodeEditorProps {
  node: NodeDTO
  currentNodeId: string | null
  currentNodeName: string | null
  isSubmitting: boolean
  error: string | null
  onCancel: () => void
  onSubmit: (
    input: Omit<UpdateNodeInput, 'projectId' | 'expectedRevision' | 'nodeId'>
  ) => Promise<boolean>
}

function isActionNode(node: NodeDTO): node is Extract<NodeDTO, { type: 'TASK' | 'DECISION' }> {
  return node.type === 'TASK' || node.type === 'DECISION'
}

export function NodeEditor({
  node,
  currentNodeId,
  currentNodeName,
  isSubmitting,
  error,
  onCancel,
  onSubmit
}: NodeEditorProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const actionNode = isActionNode(node) ? node : null
  const [title, setTitle] = useState(node.title)
  const [status, setStatus] = useState<ActionStatus | null>(actionNode?.actionStatus ?? null)
  const [blockedReason, setBlockedReason] = useState(actionNode?.blockedReason ?? '')
  const [decisionResult, setDecisionResult] = useState(
    actionNode?.type === 'DECISION' ? actionNode.decisionResult ?? '' : ''
  )
  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      titleRef.current?.focus()
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const normalizedTitle = title.trim()
    if (normalizedTitle.length === 0 || normalizedTitle.length > 120) {
      setValidationError(
        normalizedTitle.length === 0 ? '请输入节点名称。' : '节点名称不能超过 120 个字符。'
      )
      return
    }
    if (status === 'BLOCKED' && blockedReason.trim().length === 0) {
      setValidationError('阻塞原因不能为空。')
      return
    }
    if (node.type === 'DECISION' && status === 'COMPLETED' && decisionResult.trim().length === 0) {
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

    await onSubmit({
      title,
      actionStatus: status ?? undefined,
      blockedReason: status === 'BLOCKED' ? blockedReason : undefined,
      decisionResult: node.type === 'DECISION' && status === 'COMPLETED' ? decisionResult : undefined,
      replaceCurrentNode
    })
  }

  const handleBackdrop = (event: PointerEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget && !isSubmitting) onCancel()
  }

  return (
    <dialog
      ref={dialogRef}
      className="node-dialog"
      aria-labelledby="node-editor-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!isSubmitting) onCancel()
      }}
      onPointerDown={handleBackdrop}
    >
      <form className="node-dialog__form" onSubmit={handleSubmit} noValidate>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">编辑节点</p>
            <h2 id="node-editor-title">编辑节点</h2>
          </div>
          <button type="button" className="icon-button" disabled={isSubmitting} aria-label="关闭" onClick={onCancel}>×</button>
        </div>

        <label className="field">
          <span>节点名称</span>
          <input
            ref={titleRef}
            value={title}
            maxLength={121}
            disabled={isSubmitting}
            onChange={(event) => {
              setTitle(event.target.value)
              setValidationError(null)
            }}
          />
          <span className="field__counter">{title.length}/120</span>
        </label>

        <label className="field">
          <span>节点类型</span>
          <input value={nodeTypeLabel[node.type]} disabled readOnly />
          <span className="field__hint">类型在创建后不可更改。</span>
        </label>

        {actionNode ? (
          <label className="field">
            <span>节点状态</span>
            <select
              value={status ?? actionNode.actionStatus}
              disabled={isSubmitting}
              onChange={(event) => {
                setStatus(event.target.value as ActionStatus)
                setValidationError(null)
              }}
            >
              {actionStatusOptions(actionNode.actionStatus).map((value) => (
                <option key={value} value={value}>{nodeStatusLabel[value]}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="field">
            <span>节点状态</span>
            <input value={nodeStatusLabel[node.containerStatus ?? 'EMPTY']} disabled readOnly />
            <span className="field__hint">容器状态由后代 任务和决策 自动计算。</span>
          </label>
        )}

        {status === 'BLOCKED' && (
          <label className="field">
            <span>阻塞原因 <em aria-hidden="true">*</em></span>
            <textarea
              value={blockedReason}
              maxLength={501}
              rows={3}
              disabled={isSubmitting}
              onChange={(event) => setBlockedReason(event.target.value)}
            />
            <span className="field__counter">{blockedReason.length}/500</span>
          </label>
        )}

        {node.type === 'DECISION' && status === 'COMPLETED' && (
          <label className="field">
            <span>决策结果 <em aria-hidden="true">*</em></span>
            <textarea
              value={decisionResult}
              maxLength={1001}
              rows={4}
              disabled={isSubmitting}
              onChange={(event) => setDecisionResult(event.target.value)}
            />
            <span className="field__counter">{decisionResult.length}/1000</span>
          </label>
        )}

        {validationError && <p className="form-error" role="alert">{validationError}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="dialog-actions">
          <button type="button" className="button button--secondary" disabled={isSubmitting} onClick={onCancel}>取消</button>
          <button type="submit" className="button button--primary" disabled={isSubmitting}>
            {isSubmitting ? '正在保存…' : '保存节点'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

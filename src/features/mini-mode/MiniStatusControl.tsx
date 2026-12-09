import { useEffect, useState } from 'react'

import type { ActionStatus, NodeType } from '../../models/node'
import { BlockedReasonEditor } from './BlockedReasonEditor'

const STATUS_OPTIONS: Array<{ value: ActionStatus; label: string }> = [
  { value: 'NOT_STARTED', label: '未开始' },
  { value: 'IN_PROGRESS', label: '进行中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'BLOCKED', label: '已阻塞' }
]

interface MiniStatusControlProps {
  nodeId: string
  currentStatus: ActionStatus
  currentBlockedReason: string | null
  nodeType: Extract<NodeType, 'TASK' | 'DECISION'>
  currentDecisionResult: string | null
  disabled: boolean
  onSubmit: (status: ActionStatus, blockedReason?: string, decisionResult?: string) => Promise<boolean>
}

export function MiniStatusControl({
  nodeId,
  currentStatus,
  currentBlockedReason,
  nodeType,
  currentDecisionResult,
  disabled,
  onSubmit
}: MiniStatusControlProps): React.JSX.Element {
  const [status, setStatus] = useState<ActionStatus>(currentStatus)
  const [blockedReason, setBlockedReason] = useState(currentBlockedReason ?? '')
  const [decisionResult, setDecisionResult] = useState(currentDecisionResult ?? '')

  useEffect(() => {
    setStatus(currentStatus)
    setBlockedReason(currentBlockedReason ?? '')
    setDecisionResult(currentDecisionResult ?? '')
  }, [nodeId, currentStatus, currentBlockedReason, currentDecisionResult])

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (status === 'BLOCKED' && blockedReason.trim().length === 0) return
    if (status === 'COMPLETED' && nodeType === 'DECISION' && decisionResult.trim().length === 0) return
    await onSubmit(
      status,
      status === 'BLOCKED' ? blockedReason : undefined,
      status === 'COMPLETED' && nodeType === 'DECISION' ? decisionResult : undefined
    )
  }

  const selectStatus = async (nextStatus: ActionStatus): Promise<void> => {
    setStatus(nextStatus)
    if (nextStatus === 'BLOCKED') return
    if (nextStatus === 'COMPLETED' && nodeType === 'DECISION' && decisionResult.trim().length === 0) return
    await onSubmit(
      nextStatus,
      undefined,
      nextStatus === 'COMPLETED' && nodeType === 'DECISION' ? decisionResult : undefined
    )
  }

  return (
    <section className="mini-quick-section" aria-labelledby="mini-status-title">
      <h3 id="mini-status-title">状态</h3>
      <form className="mini-status-control" onSubmit={(event) => void submit(event)}>
        <div className="mini-status-control__row is-select-only">
          <select aria-label="节点状态" value={status} disabled={disabled}
            onChange={(event) => void selectStatus(event.target.value as ActionStatus)}>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        {status === 'BLOCKED' && (
          <div className="mini-status-required">
            <BlockedReasonEditor value={blockedReason} disabled={disabled} onChange={setBlockedReason} />
            <button type="submit" disabled={disabled || blockedReason.trim().length === 0}>确认阻塞</button>
          </div>
        )}
        {status === 'COMPLETED' && nodeType === 'DECISION' && !currentDecisionResult && (
          <div className="mini-status-required">
            <input aria-label="决策结果" value={decisionResult} disabled={disabled}
              placeholder="填写决策结果" onChange={(event) => setDecisionResult(event.target.value)} />
            <button type="submit" disabled={disabled || decisionResult.trim().length === 0}>确认完成</button>
          </div>
        )}
      </form>
    </section>
  )
}

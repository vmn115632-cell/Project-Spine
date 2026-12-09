import { useEffect, useState } from 'react'

import type { NodeDTO } from '../../models/node'
import type { MiniQuickActionCommand } from '../../models/miniWindow'
import { nodeStatusLabel } from '../framework-builder/nodePresentation'
import { MiniChecklist } from './MiniChecklist'
import { MiniQuickNote } from './MiniQuickNote'
import { MiniStatusControl } from './MiniStatusControl'

type ActionNode = Extract<NodeDTO, { type: 'TASK' | 'DECISION' }>

interface MiniQuickActionPopoverProps {
  node: ActionNode
  expectedRevision: number
  isCurrent: boolean
  onClose: () => void
  onRun: (command: MiniQuickActionCommand) => Promise<void>
  onOpenInMain: (nodeId: string) => Promise<void>
}

export function MiniQuickActionPopover({
  node,
  expectedRevision,
  isCurrent,
  onClose,
  onRun,
  onOpenInMain
}: MiniQuickActionPopoverProps): React.JSX.Element {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
    setMessage(null)
  }, [node.id])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !isPending) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isPending, onClose])

  const run = async (command: MiniQuickActionCommand, successMessage: string): Promise<boolean> => {
    if (isPending) return false
    setIsPending(true)
    setError(null)
    setMessage(null)
    try {
      await onRun(command)
      setMessage(successMessage)
      return true
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '操作未保存，请重试。')
      return false
    } finally {
      setIsPending(false)
    }
  }

  const openInMain = async (): Promise<void> => {
    if (isPending) return
    setIsPending(true)
    setError(null)
    setMessage(null)
    try {
      await onOpenInMain(node.id)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '无法在主界面打开此节点。')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="mini-quick-layer" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isPending) onClose()
    }}>
      <aside className="mini-quick-popover" role="dialog" aria-modal="false"
        aria-labelledby="mini-quick-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="mini-quick-popover__header">
          <div>
            <h2 id="mini-quick-title">{node.title}</h2>
            <p>{nodeStatusLabel[node.actionStatus]}{isCurrent ? ' · 当前节点' : ''}</p>
          </div>
          <button type="button" className="mini-quick-close" aria-label="关闭快速操作"
            disabled={isPending} onClick={onClose}>×</button>
        </header>

        <div className="mini-quick-popover__body">
          <MiniQuickNote nodeId={node.id} notes={node.notes} disabled={isPending}
            onAppend={(note) => run({
              type: 'APPEND_NOTE', expectedRevision, nodeId: node.id, note
            }, '记录已追加。')} />
          <MiniChecklist items={node.checklistItems} disabled={isPending}
            onToggle={(item) => void run({
              type: 'TOGGLE_CHECKLIST', expectedRevision, nodeId: node.id,
              itemId: item.id, isCompleted: !item.isCompleted
            }, '任务清单已更新。')} />
          <MiniStatusControl nodeId={node.id} currentStatus={node.actionStatus}
            currentBlockedReason={node.blockedReason} nodeType={node.type}
            currentDecisionResult={node.type === 'DECISION' ? node.decisionResult : null}
            disabled={isPending}
            onSubmit={(status, blockedReason, decisionResult) => run({
              type: 'SET_STATUS', expectedRevision, nodeId: node.id, status, blockedReason, decisionResult
            }, '节点状态已更新。')} />
        </div>

        <button type="button" className="mini-quick-open-main" disabled={isPending}
          onClick={() => void openInMain()}>
          <span>在主界面打开此节点</span>
          <span aria-hidden="true">›</span>
        </button>

        {isPending && <p className="mini-quick-feedback" role="status">正在处理…</p>}
        {message && !isPending && <p className="mini-quick-feedback is-success" role="status">{message}</p>}
        {error && <p className="mini-quick-feedback is-error" role="alert">{error}</p>}
      </aside>
    </div>
  )
}

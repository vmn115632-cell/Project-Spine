import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'

import type { NodeType } from '../../models/node'
import {
  creatableChildTypes,
  nodeTypeLabel,
  type DisplayStatus
} from './nodePresentation'
import type { TreeItem } from './treeModel'

interface NodeCreateDialogProps {
  parent: TreeItem & { type: 'PROJECT' | 'PHASE' | 'MODULE'; status: DisplayStatus }
  isSubmitting: boolean
  error: string | null
  onCancel: () => void
  onSubmit: (input: { parentId: string | null; type: NodeType; title: string }) => Promise<boolean>
}

export function NodeCreateDialog({
  parent,
  isSubmitting,
  error,
  onCancel,
  onSubmit
}: NodeCreateDialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const allowedTypes = creatableChildTypes[parent.type]
  const [title, setTitle] = useState('')
  const [type, setType] = useState<NodeType>(allowedTypes[0])
  const [titleError, setTitleError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      titleRef.current?.focus()
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const normalized = title.trim()
    if (normalized.length === 0) {
      setTitleError('请输入节点名称。')
      return
    }
    if (normalized.length > 120) {
      setTitleError('节点名称不能超过 120 个字符。')
      return
    }

    await onSubmit({
      parentId: parent.type === 'PROJECT' ? null : parent.id,
      type,
      title
    })
  }

  const handleBackdrop = (event: PointerEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget && !isSubmitting) {
      onCancel()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="node-dialog"
      aria-labelledby="node-create-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!isSubmitting) onCancel()
      }}
      onPointerDown={handleBackdrop}
    >
      <form className="node-dialog__form" onSubmit={handleSubmit} noValidate>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">新增节点</p>
            <h2 id="node-create-title">添加到“{parent.title}”</h2>
          </div>
          <button type="button" className="icon-button" disabled={isSubmitting} aria-label="关闭" onClick={onCancel}>×</button>
        </div>

        <label className="field">
          <span>节点名称 <em aria-hidden="true">*</em></span>
          <input
            ref={titleRef}
            value={title}
            maxLength={121}
            disabled={isSubmitting}
            aria-invalid={Boolean(titleError)}
            onChange={(event) => {
              setTitle(event.target.value)
              setTitleError(null)
            }}
          />
          <span className="field__counter">{title.length}/120</span>
          {titleError && <span className="field__error">{titleError}</span>}
        </label>

        <label className="field">
          <span>节点类型</span>
          <select
            value={type}
            disabled={isSubmitting || allowedTypes.length === 1}
            onChange={(event) => setType(event.target.value as NodeType)}
          >
            {allowedTypes.map((value) => (
              <option key={value} value={value}>{nodeTypeLabel[value]}</option>
            ))}
          </select>
          <span className="field__hint">只显示当前父级允许创建的类型。</span>
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="dialog-actions">
          <button type="button" className="button button--secondary" disabled={isSubmitting} onClick={onCancel}>取消</button>
          <button type="submit" className="button button--primary" disabled={isSubmitting}>
            {isSubmitting ? '正在创建…' : '创建节点'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

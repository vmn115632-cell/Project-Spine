import { useEffect, useRef, type PointerEvent } from 'react'

interface NodeDeleteDialogProps {
  title: string
  descendantCount: number
  isSubmitting: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => Promise<boolean>
}

export function NodeDeleteDialog({
  title,
  descendantCount,
  isSubmitting,
  error,
  onCancel,
  onConfirm
}: NodeDeleteDialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      cancelRef.current?.focus()
    }
  }, [])

  const handleBackdrop = (event: PointerEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget && !isSubmitting) onCancel()
  }

  return (
    <dialog
      ref={dialogRef}
      className="node-dialog node-dialog--danger"
      aria-labelledby="node-delete-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!isSubmitting) onCancel()
      }}
      onPointerDown={handleBackdrop}
    >
      <div className="node-dialog__form">
        <div className="danger-mark" aria-hidden="true">!</div>
        <h2 id="node-delete-title">删除“{title}”？</h2>
        {descendantCount > 0 ? (
          <p>包含：<strong>{descendantCount} 个子节点</strong>。确认后将删除整个子树，此操作无法撤销。</p>
        ) : (
          <p>确认后将永久删除此节点，此操作无法撤销。</p>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="dialog-actions">
          <button ref={cancelRef} type="button" className="button button--secondary" disabled={isSubmitting} onClick={onCancel}>取消</button>
          <button type="button" className="button button--danger-solid" disabled={isSubmitting} onClick={() => void onConfirm()}>
            {isSubmitting ? '正在删除…' : '确认删除'}
          </button>
        </div>
      </div>
    </dialog>
  )
}

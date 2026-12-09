import { useEffect, useRef, type PointerEvent } from 'react'

import type { ProjectSummaryDTO } from '../../models/project'

interface DeleteProjectDialogProps {
  project: ProjectSummaryDTO
  isSubmitting: boolean
  submitError: string | null
  onCancel: () => void
  onConfirm: () => Promise<void>
}

export function DeleteProjectDialog({
  project,
  isSubmitting,
  submitError,
  onCancel,
  onConfirm
}: DeleteProjectDialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      cancelRef.current?.focus()
    }
  }, [])

  const handleBackdropPointerDown = (event: PointerEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget && !isSubmitting) onCancel()
  }

  return (
    <dialog ref={dialogRef} className="project-delete-dialog"
      aria-labelledby="delete-project-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!isSubmitting) onCancel()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !isSubmitting) {
          event.preventDefault()
          event.stopPropagation()
          onCancel()
        }
      }}
      onPointerDown={handleBackdropPointerDown}>
      <section className="project-delete-dialog__content">
        <div className="dialog-heading project-delete-dialog__heading">
          <div>
            <p className="eyebrow">危险操作</p>
            <h2 id="delete-project-title">删除项目？</h2>
          </div>
          <button type="button" className="icon-button" aria-label="关闭删除确认窗口"
            disabled={isSubmitting} onClick={onCancel}>×</button>
        </div>

        <dl className="project-delete-summary">
          <div><dt>项目名称</dt><dd>{project.name}</dd></div>
          <div><dt>节点数量</dt><dd>{project.nodeCount} 个节点</dd></div>
        </dl>
        <p className="project-delete-warning">
          将从当前数据中删除该项目及其工作现场。此操作不能直接撤销。删除前会按照现有安全机制创建保护备份。
        </p>
        {submitError && <p className="form-error" role="alert">{submitError}</p>}
        <div className="dialog-actions">
          <button ref={cancelRef} type="button" className="button button--secondary"
            disabled={isSubmitting} onClick={onCancel}>取消</button>
          <button type="button" className="button button--danger-solid"
            disabled={isSubmitting} onClick={() => void onConfirm()}>
            {isSubmitting ? '正在创建保护备份…' : '删除项目'}
          </button>
        </div>
      </section>
    </dialog>
  )
}

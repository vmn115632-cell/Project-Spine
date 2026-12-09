import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'

import type { ProjectSummaryDTO } from '../../models/project'

interface EditProjectDialogProps {
  project: ProjectSummaryDTO
  isSubmitting: boolean
  submitError: string | null
  onCancel: () => void
  onSubmit: (input: { name: string; goal: string }) => Promise<boolean>
  onDelete: () => void
}

interface FieldErrors {
  name?: string
  goal?: string
}

export function validateProjectDetails(name: string, goal: string): FieldErrors {
  const errors: FieldErrors = {}
  const normalizedName = name.trim()
  if (normalizedName.length === 0) errors.name = '请输入项目名称。'
  else if (normalizedName.length > 80) errors.name = '项目名称不能超过 80 个字符。'
  if (goal.length > 500) errors.goal = '项目描述不能超过 500 个字符。'
  return errors
}

export function EditProjectDialog({
  project,
  isSubmitting,
  submitError,
  onCancel,
  onSubmit,
  onDelete
}: EditProjectDialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(project.name)
  const [goal, setGoal] = useState(project.goal ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      nameInputRef.current?.focus()
      nameInputRef.current?.select()
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const nextErrors = validateProjectDetails(name, goal)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0 || isSubmitting) return
    await onSubmit({ name: name.trim(), goal })
  }

  const handleBackdropPointerDown = (event: PointerEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget && !isSubmitting) onCancel()
  }

  return (
    <dialog ref={dialogRef} className="project-edit-dialog"
      aria-labelledby="edit-project-title"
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
      <form className="project-edit-form" onSubmit={handleSubmit} noValidate>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">项目设置</p>
            <h2 id="edit-project-title">编辑项目</h2>
          </div>
          <button type="button" className="icon-button" aria-label="关闭编辑项目窗口"
            disabled={isSubmitting} onClick={onCancel}>×</button>
        </div>

        <label className="field">
          <span>项目名称 <em aria-hidden="true">*</em></span>
          <input ref={nameInputRef} value={name} maxLength={81}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'edit-project-name-error' : undefined}
            disabled={isSubmitting}
            onChange={(event) => {
              setName(event.target.value)
              if (errors.name) setErrors((current) => ({ ...current, name: undefined }))
            }} />
          <span className="field__counter">{name.length}/80</span>
          {errors.name && <span id="edit-project-name-error" className="field__error">{errors.name}</span>}
        </label>

        <label className="field">
          <span>项目描述</span>
          <textarea value={goal} rows={5} maxLength={501}
            aria-invalid={Boolean(errors.goal)}
            aria-describedby={errors.goal ? 'edit-project-goal-error' : undefined}
            placeholder="简要描述项目希望达成的目标"
            disabled={isSubmitting}
            onChange={(event) => {
              setGoal(event.target.value)
              if (errors.goal) setErrors((current) => ({ ...current, goal: undefined }))
            }} />
          <span className="field__counter">{goal.length}/500</span>
          {errors.goal && <span id="edit-project-goal-error" className="field__error">{errors.goal}</span>}
        </label>

        {submitError && <p className="form-error" role="alert">{submitError}</p>}

        <div className="dialog-actions">
          <button type="button" className="button button--secondary" disabled={isSubmitting} onClick={onCancel}>取消</button>
          <button type="submit" className="button button--primary" disabled={isSubmitting}>
            {isSubmitting ? '正在保存…' : '保存修改'}
          </button>
        </div>

        <section className="project-danger-zone" aria-labelledby="project-danger-title">
          <div>
            <h3 id="project-danger-title">危险操作</h3>
            <p>删除该项目及其所有节点。</p>
          </div>
          <button type="button" className="button project-danger-zone__button"
            disabled={isSubmitting} onClick={onDelete}>删除项目</button>
        </section>
      </form>
    </dialog>
  )
}

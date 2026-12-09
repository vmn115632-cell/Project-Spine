import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'

interface CreateProjectDialogProps {
  isSubmitting: boolean
  submitError: string | null
  onCancel: () => void
  onSubmit: (input: { name: string; goal: string }) => Promise<boolean>
}

interface FieldErrors {
  name?: string
  goal?: string
}

function validate(name: string, goal: string): FieldErrors {
  const errors: FieldErrors = {}
  const normalizedName = name.trim()

  if (normalizedName.length === 0) {
    errors.name = '请输入项目名称。'
  } else if (normalizedName.length > 80) {
    errors.name = '项目名称不能超过 80 个字符。'
  }

  if (goal.length > 500) {
    errors.goal = '项目描述不能超过 500 个字符。'
  }

  return errors
}

export function CreateProjectDialog({
  isSubmitting,
  submitError,
  onCancel,
  onSubmit
}: CreateProjectDialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      nameInputRef.current?.focus()
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const nextErrors = validate(name, goal)
    setErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0 || isSubmitting) {
      return
    }

    await onSubmit({ name, goal })
  }

  const handleBackdropPointerDown = (event: PointerEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget && !isSubmitting) {
      onCancel()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="create-project-dialog"
      aria-labelledby="create-project-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!isSubmitting) {
          onCancel()
        }
      }}
      onPointerDown={handleBackdropPointerDown}
    >
      <form className="create-project-form" onSubmit={handleSubmit} noValidate>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">新建项目</p>
            <h2 id="create-project-title">创建一个新项目</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="关闭创建项目窗口"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            ×
          </button>
        </div>

        <label className="field">
          <span>项目名称 <em aria-hidden="true">*</em></span>
          <input
            ref={nameInputRef}
            value={name}
            maxLength={81}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'project-name-error' : undefined}
            placeholder="例如：Project Spine"
            disabled={isSubmitting}
            onChange={(event) => {
              setName(event.target.value)
              if (errors.name) {
                setErrors((current) => ({ ...current, name: undefined }))
              }
            }}
          />
          <span className="field__counter">{name.length}/80</span>
          {errors.name && <span id="project-name-error" className="field__error">{errors.name}</span>}
        </label>

        <label className="field">
          <span>项目描述</span>
          <textarea
            value={goal}
            rows={5}
            maxLength={501}
            aria-invalid={Boolean(errors.goal)}
            aria-describedby={errors.goal ? 'project-goal-error' : undefined}
            placeholder="简要描述项目希望达成的目标"
            disabled={isSubmitting}
            onChange={(event) => {
              setGoal(event.target.value)
              if (errors.goal) {
                setErrors((current) => ({ ...current, goal: undefined }))
              }
            }}
          />
          <span className="field__counter">{goal.length}/500</span>
          {errors.goal && <span id="project-goal-error" className="field__error">{errors.goal}</span>}
        </label>

        {submitError && <p className="form-error" role="alert">{submitError}</p>}

        <div className="dialog-actions">
          <button type="button" className="button button--secondary" disabled={isSubmitting} onClick={onCancel}>
            取消
          </button>
          <button type="submit" className="button button--primary" disabled={isSubmitting}>
            {isSubmitting ? '正在创建…' : '创建项目'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

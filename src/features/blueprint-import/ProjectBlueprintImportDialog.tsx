import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'

import {
  parseProjectBlueprintJson,
  type BlueprintValidationResult,
  type ProjectSpineBlueprintV01
} from '../../models/blueprint'
import { BlueprintPreview } from './BlueprintPreview'

interface ProjectBlueprintImportDialogProps {
  isSubmitting: boolean
  submitError: string | null
  onClearError: () => void
  onCancel: () => void
  onSubmit: (blueprint: ProjectSpineBlueprintV01) => Promise<boolean>
}

export function ProjectBlueprintImportDialog({
  isSubmitting,
  submitError,
  onClearError,
  onCancel,
  onSubmit
}: ProjectBlueprintImportDialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const textAreaRef = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<'PASTE' | 'FILE'>('PASTE')
  const [source, setSource] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [inputError, setInputError] = useState<string | null>(null)
  const [result, setResult] = useState<BlueprintValidationResult | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      textAreaRef.current?.focus()
    }
  }, [])

  const invalidatePreview = (): void => {
    setResult(null)
    setInputError(null)
    onClearError()
  }

  const analyze = (): void => {
    onClearError()
    if (!source.trim()) {
      setInputError(mode === 'FILE' ? '请选择包含项目脉络的 .json 文件。' : '请粘贴脉络 JSON。')
      setResult(null)
      return
    }
    setInputError(null)
    setResult(parseProjectBlueprintJson(source))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!result?.blueprint || result.errors.length > 0 || isSubmitting) return
    await onSubmit(result.blueprint)
  }

  const selectMode = (nextMode: 'PASTE' | 'FILE'): void => {
    setMode(nextMode)
    setSource('')
    setFileName(null)
    invalidatePreview()
    if (nextMode === 'PASTE') requestAnimationFrame(() => textAreaRef.current?.focus())
  }

  const handleBackdropPointerDown = (event: PointerEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget && !isSubmitting) onCancel()
  }

  return (
    <dialog ref={dialogRef} className="blueprint-import-dialog" aria-labelledby="blueprint-import-title"
      onCancel={(event) => { event.preventDefault(); if (!isSubmitting) onCancel() }}
      onPointerDown={handleBackdropPointerDown}>
      <form className="blueprint-import-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <header className="blueprint-import-header">
          <div>
            <p className="eyebrow">Project Spine 脉络蓝图 V0.1</p>
            <h2 id="blueprint-import-title">导入脉络</h2>
            <p>校验并预览后，作为一个新项目导入。</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭导入脉络窗口"
            disabled={isSubmitting} onClick={onCancel}>×</button>
        </header>

        <div className="blueprint-import-tabs" role="tablist" aria-label="脉络蓝图输入方式">
          <button type="button" role="tab" aria-selected={mode === 'PASTE'} onClick={() => selectMode('PASTE')}>粘贴 JSON</button>
          <button type="button" role="tab" aria-selected={mode === 'FILE'} onClick={() => selectMode('FILE')}>选择 .json 文件</button>
        </div>

        <section className="blueprint-import-input" aria-label="脉络蓝图输入">
          {mode === 'PASTE' ? (
            <label className="field">
              <span>脉络 JSON</span>
              <textarea ref={textAreaRef} value={source} rows={13} spellCheck={false}
                placeholder="在此粘贴 Project Spine 脉络蓝图 V0.1 JSON"
                disabled={isSubmitting}
                onChange={(event) => { setSource(event.target.value); invalidatePreview() }} />
            </label>
          ) : (
            <div className="blueprint-file-input">
              <label className="button button--secondary">
                选择 JSON 文件
                <input type="file" accept=".json,application/json" disabled={isSubmitting}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    invalidatePreview()
                    setFileName(file.name)
                    if (!file.name.toLowerCase().endsWith('.json')) {
                      setSource('')
                      setInputError('只支持 .json 文件。')
                      return
                    }
                    void file.text().then((text) => setSource(text)).catch(() => {
                      setSource('')
                      setInputError('文件读取失败，请重新选择。')
                    })
                  }} />
              </label>
              <span>{fileName ?? '尚未选择文件'}</span>
            </div>
          )}
          <button type="button" className="button button--secondary blueprint-preview-button"
            disabled={isSubmitting} onClick={analyze}>解析并预览</button>
          {inputError && <p className="form-error" role="alert">{inputError}</p>}
        </section>

        {result && <BlueprintPreview result={result} />}
        {submitError && <p className="form-error blueprint-submit-error" role="alert">{submitError}</p>}

        <footer className="blueprint-import-actions">
          <span>{result?.blueprint ? '将创建一个新项目' : '输入不会在预览前写入项目'}</span>
          <div>
            <button type="button" className="button button--secondary" disabled={isSubmitting} onClick={onCancel}>取消</button>
            <button type="submit" className="button button--primary"
              disabled={!result?.blueprint || result.errors.length > 0 || isSubmitting}>
              {isSubmitting ? '正在导入…' : '确认导入'}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  )
}

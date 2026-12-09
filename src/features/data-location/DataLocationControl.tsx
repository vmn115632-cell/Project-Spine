import { useState } from 'react'

import type { DataLocationBridge, DataLocationInfo, DataLocationSelection } from '../../models/dataLocation'

export function DataLocationControl({
  bridge,
  compact = false
}: {
  bridge: DataLocationBridge
  compact?: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [info, setInfo] = useState<DataLocationInfo | null>(null)
  const [selection, setSelection] = useState<DataLocationSelection | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const show = async (): Promise<void> => {
    setOpen(true)
    setError(null)
    try {
      setInfo(await bridge.getDataLocation())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '数据位置读取失败。')
    }
  }

  const choose = async (): Promise<void> => {
    setError(null)
    try {
      setSelection(await bridge.selectDataLocation())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '所选目录不可用。')
    }
  }

  const apply = async (): Promise<void> => {
    if (!selection || selection.kind === 'SAME') return
    setPending(true)
    setError(null)
    try {
      await bridge.applyDataLocation({
        targetPath: selection.path,
        mode: selection.kind === 'EXISTING' ? 'USE_EXISTING' : 'MIGRATE',
        confirmed: true
      })
    } catch (cause) {
      setPending(false)
      setError(cause instanceof Error ? cause.message : '数据位置更改失败，原位置仍在使用。')
    }
  }

  return (
    <>
      <button type="button" className={compact ? 'mini-data-settings' : 'button button--secondary'}
        onClick={() => void show()} aria-label="数据位置设置">
        {compact ? '⚙ 数据' : '数据位置'}
      </button>
      {open && (
        <div className="dialog-backdrop data-location-layer" role="presentation">
          <section className="dialog-card data-location-dialog" role="dialog" aria-modal="true"
            aria-labelledby="data-location-title">
            <h2 id="data-location-title">业务数据位置</h2>
            <p className="data-location-label">当前目录</p>
            <code className="data-location-path">{info?.currentRoot ?? '正在读取…'}</code>
            <p className="data-location-note">SQLite、工作现场、备份与恢复资料使用此目录。少量启动定位配置和系统缓存仍保留在默认应用位置。</p>
            {selection && (
              <div className={`data-location-selection is-${selection.kind.toLowerCase()}`}>
                <strong>{selection.message}</strong>
                <code>{selection.path}</code>
              </div>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="dialog-actions data-location-actions">
              <button type="button" className="button button--secondary" disabled={pending}
                onClick={() => void bridge.openDataLocation().catch((cause: unknown) => {
                  setError(cause instanceof Error ? cause.message : '目录打开失败。')
                })}>打开目录</button>
              <button type="button" className="button button--secondary" disabled={pending}
                onClick={() => void choose()}>更改位置</button>
              <span className="dialog-actions__spacer" />
              <button type="button" className="button button--secondary" disabled={pending}
                onClick={() => setOpen(false)}>取消</button>
              {selection && selection.kind !== 'SAME' && (
                <button type="button" className="button button--primary" disabled={pending}
                  onClick={() => void apply()}>
                  {pending ? '正在验证并切换…' : selection.kind === 'EXISTING' ? '使用已有数据并重启' : '安全迁移并重启'}
                </button>
              )}
            </div>
            <p className="data-location-warning">迁移成功后原数据副本会保留，不会自动删除。迁移失败时仍使用原位置。</p>
          </section>
        </div>
      )}
    </>
  )
}

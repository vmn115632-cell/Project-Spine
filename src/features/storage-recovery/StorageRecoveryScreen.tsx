import { useState } from 'react'

import type { StorageStartupState } from '../../models/storageRecovery'

interface StorageRecoveryScreenProps {
  state: Extract<StorageStartupState, { status: 'RECOVERY_REQUIRED' }>
  onRestored(): void
}

export function StorageRecoveryScreen({ state, onRestored }: StorageRecoveryScreenProps): React.JSX.Element {
  const [selectedId, setSelectedId] = useState(state.candidates[0]?.id ?? '')
  const [confirmed, setConfirmed] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const restore = async (): Promise<void> => {
    if (!selectedId || !confirmed) return
    setIsRestoring(true)
    setError(null)
    try {
      await window.projectSpine.restoreStorage({ candidateId: selectedId, confirmed })
      onRestored()
    } catch {
      setError('恢复未完成。异常数据库和备份均已保留，你可以重试或退出应用。')
    } finally {
      setIsRestoring(false)
    }
  }

  return (
    <main className="recovery-shell">
      <section className="recovery-panel" aria-labelledby="recovery-title">
        <div className="recovery-mark" aria-hidden="true">!</div>
        <p className="recovery-eyebrow">本地数据保护</p>
        <h1 id="recovery-title">当前数据读取异常</h1>
        <p className="recovery-message">{state.message}</p>
        <div className="recovery-assurance">
          恢复前会保留当前异常数据库的独立副本，不会直接删除原始数据。
        </div>

        {state.candidates.length > 0 ? (
          <>
            <fieldset className="recovery-candidates">
              <legend>选择已验证备份</legend>
              {state.candidates.map((candidate) => (
                <label className="recovery-candidate" key={candidate.id}>
                  <input
                    type="radio"
                    name="recovery-candidate"
                    checked={selectedId === candidate.id}
                    onChange={() => setSelectedId(candidate.id)}
                  />
                  <span>
                    <strong>{formatTime(candidate.timestamp)}</strong>
                    <small>
                      {candidate.type === 'PRE_MIGRATION' ? '升级前备份' : candidate.type === 'PROTECTIVE' ? '操作前保护备份' : '自动备份'} · Schema v{candidate.schemaVersion} · {formatSize(candidate.sizeBytes)}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
            <label className="recovery-confirmation">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              <span>我确认从所选备份恢复 Project Spine 数据。</span>
            </label>
            {error && <p className="recovery-error" role="alert">{error}</p>}
            <div className="recovery-actions">
              <button className="button button--secondary" type="button" onClick={() => window.close()}>
                退出应用
              </button>
              <button
                className="button button--primary"
                type="button"
                disabled={!confirmed || !selectedId || isRestoring}
                onClick={() => void restore()}
              >
                {isRestoring ? '正在安全恢复…' : '恢复所选备份'}
              </button>
            </div>
          </>
        ) : (
          <div className="recovery-empty" role="alert">
            没有可自动恢复的有效备份。请退出应用，并保留当前数据以便后续诊断。
            <button className="button button--secondary recovery-exit" type="button" onClick={() => window.close()}>
              退出应用
            </button>
          </div>
        )}
      </section>
    </main>
  )
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  }).format(timestamp)
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

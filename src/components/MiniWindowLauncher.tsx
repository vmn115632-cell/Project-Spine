import { useState } from 'react'

interface MiniWindowLauncherProps {
  projectId: string
}

export function MiniWindowLauncher({ projectId }: MiniWindowLauncherProps): React.JSX.Element {
  const [isOpening, setIsOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openMiniWindow = async (): Promise<void> => {
    setIsOpening(true)
    setError(null)
    try {
      await window.projectSpine.openMiniWindow(projectId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '迷你窗口打开失败。')
    } finally {
      setIsOpening(false)
    }
  }

  return (
    <div className="mini-window-launcher">
      <button
        type="button"
        className="button button--secondary"
        disabled={isOpening}
        onClick={() => void openMiniWindow()}
      >
        <span aria-hidden="true">▣</span>
        {isOpening ? '切换中…' : '打开 Mini'}
      </button>
      {error && <span className="mini-window-launcher__error" role="alert">{error}</span>}
    </div>
  )
}

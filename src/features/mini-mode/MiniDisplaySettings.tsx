import { useRef } from 'react'
import type { MiniWindowSizePreset } from '../../models/miniWindow'

const sizes: Record<MiniWindowSizePreset, string> = {
  COMPACT: '紧凑', COMFORTABLE: '标准', WIDE: '宽屏'
}

export function MiniDisplaySettings({ size, disabled, onChange }: {
  size: MiniWindowSizePreset
  disabled: boolean
  onChange: (size: MiniWindowSizePreset) => void
}): React.JSX.Element {
  const ref = useRef<HTMLDetailsElement>(null)
  return (
    <details className="mini-display-settings" ref={ref}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
      }} onKeyDown={(event) => {
      if (event.key === 'Escape' && ref.current) {
        ref.current.open = false
        ref.current.querySelector('summary')?.focus()
      }
    }}>
      <summary aria-label="显示设置" title="显示设置"><span aria-hidden="true">⚙</span><span className="sr-only">显示设置</span></summary>
      <div className="mini-display-options" role="group" aria-label="窗口尺寸">
        <span>窗口尺寸</span>
        {(Object.keys(sizes) as MiniWindowSizePreset[]).map((preset) => (
          <button key={preset} type="button" aria-pressed={size === preset} disabled={disabled} onClick={() => {
            onChange(preset)
            if (ref.current) {
              ref.current.open = false
              ref.current.querySelector('summary')?.focus()
            }
          }}>{sizes[preset]}{size === preset ? ' ✓' : ''}</button>
        ))}
      </div>
    </details>
  )
}

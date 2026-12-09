import type { MiniWindowSizePreset } from '../../models/miniWindow'
import { MiniDisplaySettings } from './MiniDisplaySettings'
import { DataLocationControl } from '../data-location/DataLocationControl'

interface MiniFooterProps {
  size: MiniWindowSizePreset
  disabled: boolean
  onOpenMain: () => void
  onSizeChange: (size: MiniWindowSizePreset) => void
}

export function MiniFooter({
  size,
  disabled,
  onOpenMain,
  onSizeChange
}: MiniFooterProps): React.JSX.Element {
  return (
    <footer className="mini-footer">
      <button type="button" className="mini-open-main" disabled={disabled} onClick={onOpenMain}>
        <span className="mini-open-main__icon" aria-hidden="true">▤</span>
        <span>打开主界面</span>
        <span aria-hidden="true">›</span>
      </button>
      <DataLocationControl bridge={window.projectSpineMini} compact />
      <MiniDisplaySettings size={size} disabled={disabled} onChange={onSizeChange} />
    </footer>
  )
}

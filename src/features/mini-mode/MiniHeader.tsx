import type { ProjectAggregateDTO } from '../../models/node'
import type { ProjectSummaryDTO } from '../../models/project'
import type { MiniWindowState } from '../../models/miniWindow'
import type { TreeItem } from '../framework-builder/treeModel'
import { miniCurrentPathLabel } from './miniMapModel'
import { MiniCurrentPath } from './MiniCurrentPath'

interface MiniHeaderProps {
  aggregate: ProjectAggregateDTO
  root: TreeItem
  windowState: MiniWindowState
  isPending: boolean
  projects?: ProjectSummaryDTO[]
  onSwitchProject?: (projectId: string) => void
  onToggleAlwaysOnTop: () => void
  onPinPointerDown?: () => void
  onMinimize?: () => void
  onMinimizePointerDown?: () => void
  onClose: () => void
  onClosePointerDown?: () => void
}

export function MiniHeader({
  aggregate,
  root,
  windowState,
  isPending,
  projects = [],
  onSwitchProject = () => undefined,
  onToggleAlwaysOnTop,
  onPinPointerDown = () => undefined,
  onMinimize = () => undefined,
  onMinimizePointerDown = () => undefined,
  onClose,
  onClosePointerDown = () => undefined
}: MiniHeaderProps): React.JSX.Element {
  const currentPath = miniCurrentPathLabel(aggregate, root)

  return (
    <header className="mini-map-header">
      <div className="mini-map-header__topline">
        <div className="mini-map-header__project">
          <span className="mini-brand__mark" aria-hidden="true">S</span>
          <div>
            <select className="mini-project-switch" aria-label="切换项目"
              value={aggregate.project.id} disabled={isPending}
              onChange={(event) => onSwitchProject(event.target.value)}>
              {projects.length === 0 && <option value={aggregate.project.id}>{aggregate.project.name}</option>}
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
            <span>Project Spine</span>
          </div>
        </div>
        <div className="mini-map-header__actions">
          <button
            type="button"
            className={`mini-pin ${windowState.alwaysOnTop ? 'is-active' : ''}`}
            aria-pressed={windowState.alwaysOnTop}
            aria-label={windowState.alwaysOnTop ? '关闭窗口置顶' : '开启窗口置顶'}
            title="窗口置顶"
            disabled={isPending}
            onPointerDown={onPinPointerDown}
            onClick={onToggleAlwaysOnTop}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 3h6l-1 5 3 3v2H7v-2l3-3-1-5Z" />
              <path d="M12 13v8" />
            </svg>
          </button>
          <button type="button" className="mini-minimize" aria-label="最小化迷你窗口"
            title="最小化" onPointerDown={onMinimizePointerDown} onClick={onMinimize}>—</button>
          <button type="button" className="mini-close" aria-label="关闭迷你窗口"
            onPointerDown={onClosePointerDown} onClick={onClose}>
            ×
          </button>
        </div>
      </div>
      <div className="mini-progress-row">
        <span>总体进度</span>
        <div
          className="mini-progress"
          role="progressbar"
          aria-label="项目进度"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={aggregate.progressPercent}
        >
          <span style={{ width: `${aggregate.progressPercent}%` }} />
        </div>
        <strong>{aggregate.progressPercent}%</strong>
      </div>
      <MiniCurrentPath label={currentPath} />
    </header>
  )
}

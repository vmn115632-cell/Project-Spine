import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import type { ProjectSummaryDTO } from '../../models/project'

interface ProjectCardProps {
  project: ProjectSummaryDTO
  onOpen: (projectId: string) => void
  onEdit: (project: ProjectSummaryDTO) => void
  onDelete: (project: ProjectSummaryDTO) => void
}

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit'
})

export function ProjectCard({ project, onOpen, onEdit, onDelete }: ProjectCardProps): React.JSX.Element {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const openProject = (): void => onOpen(project.id)

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openProject()
    }
  }

  useEffect(() => {
    if (!isMenuOpen) return
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    const handlePointerDown = (event: globalThis.PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (!menuRef.current?.contains(target) && !moreButtonRef.current?.contains(target)) {
        setIsMenuOpen(false)
      }
    }
    const handleEscape = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      setIsMenuOpen(false)
      moreButtonRef.current?.focus()
    }
    window.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleEscape)
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [isMenuOpen])

  return (
    <article
      className="project-card"
      tabIndex={0}
      role="button"
      aria-label={`打开项目 ${project.name}`}
      onClick={openProject}
      onKeyDown={handleKeyDown}
    >
      <div className="project-card__topline">
        <span className="status-badge">进行中</span>
        <button ref={moreButtonRef} type="button" className="project-card__more"
          aria-label={`更多操作：${project.name}`} aria-haspopup="menu" aria-expanded={isMenuOpen}
          onClick={(event) => {
            event.stopPropagation()
            setIsMenuOpen((current) => !current)
          }}>
          ⋯
        </button>
        {isMenuOpen && (
          <div ref={menuRef} className="project-card__menu" role="menu"
            aria-label={`${project.name} 项目操作`} onClick={(event) => event.stopPropagation()}>
            <button type="button" role="menuitem" onClick={() => {
              setIsMenuOpen(false)
              onEdit(project)
            }}>编辑项目</button>
            <button type="button" role="menuitem" className="is-danger" onClick={() => {
              setIsMenuOpen(false)
              onDelete(project)
            }}>删除项目</button>
          </div>
        )}
      </div>

      <h2>{project.name}</h2>
      <p className={project.goal ? 'project-card__description' : 'project-card__description is-empty'}>
        {project.goal ?? '暂无项目描述'}
      </p>

      <div className="project-progress">
        <div className="project-progress__label">
          <span>完成进度</span>
          <strong>{project.progressPercent}%</strong>
        </div>
        <div
          className="project-progress__track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={project.progressPercent}
          aria-label={`${project.name} 完成进度`}
        >
          <span style={{ width: `${project.progressPercent}%` }} />
        </div>
      </div>

      <dl className="project-card__meta">
        <div>
          <dt>当前节点</dt>
          <dd>{project.currentNode?.name ?? '未开始'}</dd>
        </div>
        <div>
          <dt>最后更新</dt>
          <dd>
            <time dateTime={new Date(project.updatedAt).toISOString()}>
              {dateTimeFormatter.format(project.updatedAt)}
            </time>
          </dd>
        </div>
      </dl>
    </article>
  )
}

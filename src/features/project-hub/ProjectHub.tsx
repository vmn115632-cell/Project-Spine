import { useEffect, useRef, useState } from 'react'
import type { ProjectSummaryDTO } from '../../models/project'

import { useProjectHubStore } from '../../store/useProjectHubStore'
import { CreateProjectDialog } from './CreateProjectDialog'
import { DeleteProjectDialog } from './DeleteProjectDialog'
import { EditProjectDialog } from './EditProjectDialog'
import { ProjectCard } from './ProjectCard'

export function ProjectHub({ onOpenImport }: { onOpenImport: () => void }): React.JSX.Element {
  const newProjectButtonRef = useRef<HTMLButtonElement>(null)
  const wasCreateDialogOpen = useRef(false)
  const projects = useProjectHubStore((state) => state.projects)
  const queryStatus = useProjectHubStore((state) => state.queryStatus)
  const queryError = useProjectHubStore((state) => state.queryError)
  const isCreateDialogOpen = useProjectHubStore((state) => state.isCreateDialogOpen)
  const isCreating = useProjectHubStore((state) => state.isCreating)
  const createError = useProjectHubStore((state) => state.createError)
  const loadProjects = useProjectHubStore((state) => state.loadProjects)
  const openCreateDialog = useProjectHubStore((state) => state.openCreateDialog)
  const closeCreateDialog = useProjectHubStore((state) => state.closeCreateDialog)
  const createProject = useProjectHubStore((state) => state.createProject)
  const openProject = useProjectHubStore((state) => state.openProject)
  const updateProject = useProjectHubStore((state) => state.updateProject)
  const updatingProjectId = useProjectHubStore((state) => state.updatingProjectId)
  const updateError = useProjectHubStore((state) => state.updateError)
  const clearUpdateError = useProjectHubStore((state) => state.clearUpdateError)
  const deleteProject = useProjectHubStore((state) => state.deleteProject)
  const deletingProjectId = useProjectHubStore((state) => state.deletingProjectId)
  const deleteError = useProjectHubStore((state) => state.deleteError)
  const clearDeleteError = useProjectHubStore((state) => state.clearDeleteError)
  const [editCandidate, setEditCandidate] = useState<ProjectSummaryDTO | null>(null)
  const [deleteCandidate, setDeleteCandidate] = useState<ProjectSummaryDTO | null>(null)

  useEffect(() => {
    if (queryStatus === 'idle') {
      void loadProjects()
    }
  }, [loadProjects, queryStatus])

  useEffect(() => {
    if (wasCreateDialogOpen.current && !isCreateDialogOpen) {
      newProjectButtonRef.current?.focus()
    }

    wasCreateDialogOpen.current = isCreateDialogOpen
  }, [isCreateDialogOpen])

  const closeDialogAndRestoreFocus = (): void => {
    closeCreateDialog()
  }

  return (
    <main className="hub-shell">
      <header className="hub-header">
        <div className="brand-lockup" aria-label="Project Spine">
          <span className="brand-mark" aria-hidden="true">S</span>
          <div>
            <span className="brand-name">Project Spine</span>
            <span className="brand-caption">项目中心</span>
          </div>
        </div>

        <div className="hub-header__actions">
          <button type="button" className="button button--secondary" onClick={onOpenImport}>导入脉络</button>
          <button
            ref={newProjectButtonRef}
            type="button"
            className="button button--primary new-project-button"
            onClick={openCreateDialog}
          >
            <span aria-hidden="true">＋</span>
            新建项目
          </button>
        </div>
      </header>

      <section className="hub-content" aria-labelledby="projects-heading">
        <div className="section-heading">
          <div>
            <h1 id="projects-heading">项目</h1>
          </div>
          {queryStatus === 'ready' && projects.length > 0 && (
            <span className="project-count">{projects.length} 个项目</span>
          )}
        </div>

        {queryStatus === 'loading' && (
          <div className="hub-state" role="status" aria-live="polite">
            <span className="loading-indicator" aria-hidden="true" />
            <h2>正在载入项目</h2>
            <p>请稍候，正在读取本地项目。</p>
          </div>
        )}

        {queryStatus === 'error' && (
          <div className="hub-state hub-state--error" role="alert">
            <span className="state-icon" aria-hidden="true">!</span>
            <h2>项目载入失败</h2>
            <p>{queryError ?? '暂时无法读取项目。'}</p>
            <button type="button" className="button button--secondary" onClick={() => void loadProjects()}>
              重新载入
            </button>
          </div>
        )}

        {queryStatus === 'ready' && projects.length === 0 && (
          <div className="hub-state hub-empty-state">
            <span className="empty-illustration" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <h2>建立你的第一个项目脉络</h2>
            <p>创建一个空白项目，把复杂而长期的工作放回清晰的结构中。</p>
            <button type="button" className="button button--primary" onClick={openCreateDialog}>
              创建第一个项目
            </button>
          </div>
        )}

        {queryStatus === 'ready' && projects.length > 0 && (
          <div className="project-grid" aria-label="项目列表">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} onOpen={openProject}
                onEdit={(candidate) => {
                  clearUpdateError()
                  setEditCandidate(candidate)
                }}
                onDelete={(candidate) => {
                  clearDeleteError()
                  setDeleteCandidate(candidate)
                }} />
            ))}
          </div>
        )}
      </section>

      <footer className="development-notice">
        <span className="status-dot" aria-hidden="true" />
        本地保存 · 应用重启后项目仍会保留
      </footer>

      {isCreateDialogOpen && (
        <CreateProjectDialog
          isSubmitting={isCreating}
          submitError={createError}
          onCancel={closeDialogAndRestoreFocus}
          onSubmit={createProject}
        />
      )}
      {editCandidate && (
        <EditProjectDialog
          project={editCandidate}
          isSubmitting={updatingProjectId === editCandidate.id}
          submitError={updateError}
          onCancel={() => setEditCandidate(null)}
          onSubmit={async (input) => {
            const success = await updateProject(editCandidate.id, editCandidate.revision, input)
            if (success) setEditCandidate(null)
            return success
          }}
          onDelete={() => {
            clearDeleteError()
            setDeleteCandidate(editCandidate)
          }}
        />
      )}
      {deleteCandidate && (
        <DeleteProjectDialog
          project={deleteCandidate}
          isSubmitting={deletingProjectId === deleteCandidate.id}
          submitError={deleteError}
          onCancel={() => setDeleteCandidate(null)}
          onConfirm={async () => {
            const success = await deleteProject(deleteCandidate.id, deleteCandidate.name)
            if (success) {
              setDeleteCandidate(null)
              setEditCandidate(null)
            }
          }}
        />
      )}
    </main>
  )
}

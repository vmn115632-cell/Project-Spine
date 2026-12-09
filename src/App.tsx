import { useEffect, useState } from 'react'

import { ProjectBlueprintImportDialog } from './features/blueprint-import/ProjectBlueprintImportDialog'
import { FrameworkBuilder } from './features/framework-builder/FrameworkBuilder'
import { ProjectHub } from './features/project-hub/ProjectHub'
import { StorageRecoveryScreen } from './features/storage-recovery/StorageRecoveryScreen'
import { DataLocationControl } from './features/data-location/DataLocationControl'
import type { StorageStartupState } from './models/storageRecovery'
import { useProjectHubStore } from './store/useProjectHubStore'

export function App(): React.JSX.Element {
  const [storageState, setStorageState] = useState<StorageStartupState | null>(null)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const page = useProjectHubStore((state) => state.page)
  const returnToHub = useProjectHubStore((state) => state.returnToHub)
  const isImporting = useProjectHubStore((state) => state.isImporting)
  const importError = useProjectHubStore((state) => state.importError)
  const importProjectBlueprint = useProjectHubStore((state) => state.importProjectBlueprint)
  const clearImportError = useProjectHubStore((state) => state.clearImportError)
  const initializeWorkspace = useProjectHubStore((state) => state.initializeWorkspace)
  const [workspaceReady, setWorkspaceReady] = useState(false)

  useEffect(() => {
    let mounted = true
    void window.projectSpine.getStorageStartupState().then((state) => {
      if (mounted) setStorageState(state)
    })
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (storageState?.status !== 'READY') return
    let mounted = true
    void initializeWorkspace().finally(() => { if (mounted) setWorkspaceReady(true) })
    return () => { mounted = false }
  }, [initializeWorkspace, storageState?.status])

  if (storageState === null || (storageState.status === 'READY' && !workspaceReady)) {
    return <main className="recovery-shell"><div className="loading-indicator" aria-label="正在检查本地数据" /></main>
  }
  if (storageState.status === 'RECOVERY_REQUIRED') {
    return <StorageRecoveryScreen state={storageState} onRestored={() => {
      setWorkspaceReady(false)
      setStorageState({ status: 'READY' })
    }} />
  }

  const content = page.kind === 'FRAMEWORK_BUILDER'
    ? <FrameworkBuilder projectId={page.projectId} onBack={returnToHub} onOpenImport={() => setIsImportOpen(true)} />
    : <ProjectHub onOpenImport={() => setIsImportOpen(true)} />

  return (
    <>
      {content}
      <div className="data-location-main-control">
        <DataLocationControl bridge={window.projectSpine} />
      </div>
      {isImportOpen && (
        <ProjectBlueprintImportDialog
          isSubmitting={isImporting}
          submitError={importError}
          onClearError={clearImportError}
          onCancel={() => {
            if (!isImporting) {
              clearImportError()
              setIsImportOpen(false)
            }
          }}
          onSubmit={async (blueprint) => {
            const success = await importProjectBlueprint(blueprint)
            if (success) setIsImportOpen(false)
            return success
          }}
        />
      )}
    </>
  )
}

import { useEffect, useMemo, useState } from 'react'

import type { NodeDTO } from '../../models/node'
import { useFrameworkBuilderStore } from '../../store/useFrameworkBuilderStore'
import { frameworkBuilderClient } from '../../services/frameworkBuilderClient'
import { MiniWindowLauncher } from '../../components/MiniWindowLauncher'
import { NodeDetailPanel } from '../node-detail/NodeDetailPanel'
import { CanvasView } from './CanvasView'
import { NodeActions } from './NodeActions'
import { NodeCreateDialog } from './NodeCreateDialog'
import { NodeDeleteDialog } from './NodeDeleteDialog'
import { NodeEditor } from './NodeEditor'
import { NodePath } from './NodePath'
import { NodeTree } from './NodeTree'
import { ResizableWorkspace } from './ResizableWorkspace'
import { isContainerType } from './nodePresentation'
import {
  buildProjectTree,
  countTreeDescendants,
  findTreeItem,
  getTreePath
} from './treeModel'

interface FrameworkBuilderProps {
  projectId: string
  onBack: () => void
  onOpenImport: () => void
}

type OpenDialog = 'CREATE' | 'EDIT' | 'DELETE' | null
export function FrameworkBuilder({
  projectId,
  onBack,
  onOpenImport
}: FrameworkBuilderProps): React.JSX.Element {
  const aggregate = useFrameworkBuilderStore((state) => state.aggregate)
  const queryStatus = useFrameworkBuilderStore((state) => state.queryStatus)
  const queryError = useFrameworkBuilderStore((state) => state.queryError)
  const selectedNodeId = useFrameworkBuilderStore((state) => state.selectedNodeId)
  const expandedNodeIds = useFrameworkBuilderStore((state) => state.expandedNodeIds)
  const commandStatus = useFrameworkBuilderStore((state) => state.commandStatus)
  const commandError = useFrameworkBuilderStore((state) => state.commandError)
  const loadProject = useFrameworkBuilderStore((state) => state.loadProject)
  const selectNode = useFrameworkBuilderStore((state) => state.selectNode)
  const toggleNodeExpanded = useFrameworkBuilderStore((state) => state.toggleNodeExpanded)
  const clearCommandError = useFrameworkBuilderStore((state) => state.clearCommandError)
  const revealNode = useFrameworkBuilderStore((state) => state.revealNode)
  const syncAggregate = useFrameworkBuilderStore((state) => state.syncAggregate)
  const createNode = useFrameworkBuilderStore((state) => state.createNode)
  const updateNode = useFrameworkBuilderStore((state) => state.updateNode)
  const deleteNode = useFrameworkBuilderStore((state) => state.deleteNode)
  const moveNode = useFrameworkBuilderStore((state) => state.moveNode)
  const setCurrentNode = useFrameworkBuilderStore((state) => state.setCurrentNode)
  const viewMode = useFrameworkBuilderStore((state) => state.viewMode)
  const detailCollapsed = useFrameworkBuilderStore((state) => state.detailCollapsed)
  const splitRatio = useFrameworkBuilderStore((state) => state.splitRatio)
  const setViewMode = useFrameworkBuilderStore((state) => state.setViewMode)
  const setDetailCollapsed = useFrameworkBuilderStore((state) => state.setDetailCollapsed)
  const setSplitRatio = useFrameworkBuilderStore((state) => state.setSplitRatio)
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null)

  useEffect(() => {
    void loadProject(projectId)
  }, [loadProject, projectId])

  useEffect(
    () => frameworkBuilderClient.onProjectAggregateChanged(syncAggregate),
    [syncAggregate]
  )

  useEffect(
    () => frameworkBuilderClient.onMainNodeNavigation((request) => {
      if (request.projectId !== projectId) return
      revealNode(request.nodeId)
      setViewMode('TREE')
      setDetailCollapsed(false)
    }),
    [projectId, revealNode, setDetailCollapsed, setViewMode]
  )

  const treeRoot = useMemo(() => {
    if (!aggregate) return null
    try {
      return buildProjectTree(aggregate)
    } catch {
      return null
    }
  }, [aggregate])

  const selected =
    treeRoot && selectedNodeId ? findTreeItem(treeRoot, selectedNodeId) ?? treeRoot : treeRoot
  const selectedPath = treeRoot && selected ? getTreePath(treeRoot, selected.id) : []
  const selectedNode: NodeDTO | null =
    aggregate && selected && selected.type !== 'PROJECT'
      ? aggregate.nodes.find((node) => node.id === selected.id) ?? null
      : null
  const siblings =
    aggregate && selectedNode
      ? aggregate.nodes
          .filter((node) => node.parentId === selectedNode.parentId)
          .sort((left, right) => left.sortOrder - right.sortOrder)
      : []
  const siblingIndex = selectedNode
    ? siblings.findIndex((node) => node.id === selectedNode.id)
    : -1
  const createParent =
    selected && isContainerType(selected.type)
      ? { ...selected, type: selected.type }
      : null
  const isPending = commandStatus === 'pending'
  const projectStatus = aggregate?.project.status === 'ACTIVE'
    ? '进行中'
    : aggregate?.project.status === 'COMPLETED' ? '已完成' : '已归档'

  const openNodeDialog = (dialog: Exclude<OpenDialog, null>): void => {
    clearCommandError()
    setOpenDialog(dialog)
  }

  const closeNodeDialog = (): void => {
    if (!isPending) {
      setOpenDialog(null)
      clearCommandError()
    }
  }

  const handleSetCurrent = (): void => {
    if (!aggregate || !selectedNode) return
    const hasOtherCurrent =
      aggregate.currentNode !== null && aggregate.currentNode.id !== selectedNode.id
    const replaceCurrent = hasOtherCurrent
      ? window.confirm(
          `当前节点是“${aggregate.currentNode?.name ?? '未命名节点'}”。是否停止它并将“${selectedNode.title}”设为当前节点？`
        )
      : false

    if (hasOtherCurrent && !replaceCurrent) return
    void setCurrentNode(selectedNode.id, replaceCurrent)
  }

  return (
    <main className="builder-shell">
      <header className="builder-header editor-toolbar">
        <button type="button" className="back-button editor-toolbar__back" onClick={onBack}>
          <span aria-hidden="true">←</span>
          项目中心
        </button>
        {aggregate && (
          <>
            <div className="editor-toolbar__project">
              <h1 title={aggregate.project.name}>{aggregate.project.name}</h1>
              <span>{projectStatus}</span>
            </div>
            <div className="builder-view-switch" role="group" aria-label="项目脉络视图">
              <button type="button" className={viewMode === 'TREE' ? 'is-active' : ''}
                aria-pressed={viewMode === 'TREE'} onClick={() => setViewMode('TREE')}>树形</button>
              <button type="button" className={viewMode === 'CANVAS' ? 'is-active' : ''}
                aria-pressed={viewMode === 'CANVAS'} onClick={() => setViewMode('CANVAS')}>画布</button>
            </div>
            <div className="builder-header__actions">
              <button type="button" className="editor-toolbar__button" onClick={onOpenImport}>导入脉络</button>
              <MiniWindowLauncher projectId={projectId} />
              <button type="button" className="editor-toolbar__button" aria-pressed={detailCollapsed}
                onClick={() => setDetailCollapsed(!detailCollapsed)}>
                {detailCollapsed ? '展开详情' : '收起详情'}
              </button>
            </div>
          </>
        )}
      </header>

      <div className="builder-content">
        {queryStatus === 'loading' && (
          <section className="builder-state" role="status" aria-live="polite">
            <span className="loading-indicator" aria-hidden="true" />
            <h1>正在读取项目脉络</h1>
          </section>
        )}

        {queryStatus === 'error' && (
          <section className="builder-state builder-state--error" role="alert">
            <span className="state-icon" aria-hidden="true">!</span>
            <h1>项目脉络读取失败</h1>
            <p>{queryError ?? '无法读取当前项目。'}</p>
            <button type="button" className="button button--secondary" onClick={() => void loadProject(projectId)}>
              重试
            </button>
          </section>
        )}

        {queryStatus === 'ready' && aggregate && (
          <div className="builder-ready">
            <div className="editor-breadcrumb-bar">
              <NodePath path={selectedPath} />
            </div>
            <ResizableWorkspace detailCollapsed={detailCollapsed}
              initialLeftPercent={splitRatio} onRatioCommit={setSplitRatio}
              structure={viewMode === 'TREE' ? (
                <NodeTree
                  aggregate={aggregate}
                  selectedNodeId={selected?.id ?? aggregate.project.id}
                  expandedNodeIds={expandedNodeIds}
                  onSelect={selectNode}
                  onToggle={toggleNodeExpanded}
                />
              ) : (
                <CanvasView
                  aggregate={aggregate}
                  selectedNodeId={selected?.id ?? aggregate.project.id}
                  onSelect={selectNode}
                />
              )}
              detail={selected ? (
                <div className="builder-sidebar">
                  <NodeActions
                    selected={selected}
                    descendantCount={countTreeDescendants(selected)}
                    canMoveUp={siblingIndex > 0}
                    canMoveDown={siblingIndex >= 0 && siblingIndex < siblings.length - 1}
                    isPending={isPending}
                    structureReadOnly={viewMode === 'CANVAS'}
                    showSummary={!selectedNode}
                    onCreate={() => openNodeDialog('CREATE')}
                    onEdit={() => openNodeDialog('EDIT')}
                    onDelete={() => openNodeDialog('DELETE')}
                    onMove={(direction) => { if (selectedNode) void moveNode(selectedNode.id, direction) }}
                    onSetCurrent={handleSetCurrent}
                  />
                  {selectedNode && (
                    <NodeDetailPanel
                      node={selectedNode}
                      currentNodeId={aggregate.currentNode?.id ?? null}
                      currentNodeName={aggregate.currentNode?.name ?? null}
                      isSubmitting={isPending}
                      error={commandError}
                      onClearError={clearCommandError}
                      onSubmit={(input) => updateNode({ ...input, nodeId: selectedNode.id })}
                    />
                  )}
                </div>
              ) : <p className="editor-detail-empty">选择节点以查看详情。</p>}
            />

            {commandError && openDialog === null && (
              <div className="node-command-error" role="alert">
                <span>{commandError}</span>
                <button type="button" onClick={clearCommandError}>关闭</button>
              </div>
            )}

            {openDialog === 'CREATE' && createParent && (
              <NodeCreateDialog
                parent={createParent}
                isSubmitting={isPending}
                error={commandError}
                onCancel={closeNodeDialog}
                onSubmit={async (input) => {
                  const success = await createNode(input)
                  if (success) setOpenDialog(null)
                  return success
                }}
              />
            )}

            {openDialog === 'EDIT' && selectedNode && (
              <NodeEditor
                node={selectedNode}
                currentNodeId={aggregate.currentNode?.id ?? null}
                currentNodeName={aggregate.currentNode?.name ?? null}
                isSubmitting={isPending}
                error={commandError}
                onCancel={closeNodeDialog}
                onSubmit={async (input) => {
                  const success = await updateNode({ ...input, nodeId: selectedNode.id })
                  if (success) setOpenDialog(null)
                  return success
                }}
              />
            )}

            {openDialog === 'DELETE' && selectedNode && selected && (
              <NodeDeleteDialog
                title={selectedNode.title}
                descendantCount={countTreeDescendants(selected)}
                isSubmitting={isPending}
                error={commandError}
                onCancel={closeNodeDialog}
                onConfirm={async () => {
                  const success = await deleteNode(selectedNode.id)
                  if (success) setOpenDialog(null)
                  return success
                }}
              />
            )}
          </div>
        )}
      </div>
    </main>
  )
}

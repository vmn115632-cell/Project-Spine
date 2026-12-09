import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { ProjectAggregateDTO } from '../../models/node'
import type { MiniQuickActionCommand, MiniWindowSizePreset } from '../../models/miniWindow'
import type { MiniProjectUiState } from '../../models/uiState'
import {
  miniCurrentPathIds,
  miniCurrentPhase,
  miniImportantMatter,
  miniPathGoals,
  resolveMiniExpansion,
  miniProjectTree,
  reconcileMiniProjectTree,
  miniStructureKey,
  canRestoreMiniScroll
} from './miniMapModel'
import { MiniPhaseSpine } from './MiniPhaseSpine'
import { MiniQuickActionPopover } from './MiniQuickActionPopover'

interface MiniProjectMapProps {
  aggregate: ProjectAggregateDTO
  sizePreset: MiniWindowSizePreset
  onRunQuickAction?: (command: MiniQuickActionCommand) => Promise<void>
  onOpenNodeInMain?: (nodeId: string) => Promise<void>
  initialUiState?: MiniProjectUiState
  onUiStateChange?: (state: MiniProjectUiState) => Promise<void> | void
}

const ignoreUiState = (): void => undefined

export function MiniProjectMap({
  aggregate,
  sizePreset,
  onRunQuickAction = async () => undefined,
  onOpenNodeInMain = async () => undefined,
  initialUiState,
  onUiStateChange = ignoreUiState
}: MiniProjectMapProps): React.JSX.Element {
  const previousRootRef = useRef<ReturnType<typeof miniProjectTree> | null>(null)
  const root = useMemo(() => {
    const next = reconcileMiniProjectTree(previousRootRef.current, miniProjectTree(aggregate))
    previousRootRef.current = next
    return next
  }, [aggregate])
  const currentPath = useMemo(
    () => miniCurrentPathIds(aggregate, root),
    [aggregate, root]
  )
  const [preferences, setPreferences] = useState<Record<string, Record<string, boolean>>>(() => ({
    [aggregate.project.id]: Object.fromEntries(
      aggregate.nodes
        .filter((node) => node.type === 'PHASE' || node.type === 'MODULE')
        .map((node) => [node.id, initialUiState?.expandedNodeIds.includes(node.id) ?? false])
    )
  }))
  const preferenceKey = aggregate.project.id
  const expandedNodeIds = useMemo(
    () => resolveMiniExpansion(aggregate, sizePreset, preferences[preferenceKey] ?? {}),
    [aggregate, preferenceKey, preferences, sizePreset]
  )
  const goals = useMemo(() => miniPathGoals(aggregate), [aggregate])
  const currentPhase = useMemo(() => miniCurrentPhase(aggregate, root), [aggregate, root])
  const importantMatter = useMemo(() => miniImportantMatter(aggregate), [aggregate])
  const scrollRef = useRef<HTMLDivElement>(null)
  const preservedScrollTopRef = useRef(0)
  const locatedProjectRef = useRef<string | null>(null)
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialUiState?.selectedNodeId ?? aggregate.currentNode?.id ?? root.id
  )
  const [quickActionNodeId, setQuickActionNodeId] = useState<string | null>(null)
  const [pendingNodeId, setPendingNodeId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const expandedSet = useMemo(() => new Set(expandedNodeIds), [expandedNodeIds])
  const currentPathSet = useMemo(() => new Set(currentPath), [currentPath])
  const aggregateRef = useRef(aggregate)
  const currentPathRef = useRef(currentPath)
  const expandedSetRef = useRef(expandedSet)
  const preferenceKeyRef = useRef(preferenceKey)
  const pendingNodeIdRef = useRef(pendingNodeId)
  const onRunQuickActionRef = useRef(onRunQuickAction)
  aggregateRef.current = aggregate
  currentPathRef.current = currentPath
  expandedSetRef.current = expandedSet
  preferenceKeyRef.current = preferenceKey
  pendingNodeIdRef.current = pendingNodeId
  onRunQuickActionRef.current = onRunQuickAction

  useEffect(() => {
    const locationKey = `${aggregate.project.id}:${aggregate.currentNode?.id ?? ''}:${miniStructureKey(aggregate)}`
    if (locatedProjectRef.current === locationKey) return
    if (initialUiState && canRestoreMiniScroll(initialUiState, aggregate) && scrollRef.current) {
      scrollRef.current.scrollTop = initialUiState.scrollTop
      preservedScrollTopRef.current = scrollRef.current.scrollTop
      locatedProjectRef.current = locationKey
      return
    }
    const currentRow = scrollRef.current?.querySelector<HTMLElement>('.mini-tree-row.is-current')
    const navigator = scrollRef.current
    if (currentRow && navigator) {
      const rowBounds = currentRow.getBoundingClientRect()
      const navigatorBounds = navigator.getBoundingClientRect()
      navigator.scrollTop += rowBounds.top - navigatorBounds.top
        - Math.max(8, (navigatorBounds.height - rowBounds.height) / 2)
      preservedScrollTopRef.current = navigator.scrollTop
      locatedProjectRef.current = locationKey
    }
  }, [aggregate.project.id, aggregate.currentNode?.id, expandedNodeIds])

  useEffect(() => {
    if (!locatedProjectRef.current?.startsWith(`${aggregate.project.id}:`) || !scrollRef.current) return
    const navigator = scrollRef.current
    navigator.scrollTop = Math.min(
      preservedScrollTopRef.current,
      Math.max(0, navigator.scrollHeight - navigator.clientHeight)
    )
  }, [aggregate.project.id, aggregate.project.revision])

  useLayoutEffect(() => {
    void onUiStateChange({
      projectRevision: aggregate.project.revision,
      currentNodeId: aggregate.currentNode?.id ?? null,
      structureKey: miniStructureKey(aggregate),
      selectedNodeId,
      expandedNodeIds,
      scrollTop: preservedScrollTopRef.current
    })
  }, [aggregate, expandedNodeIds, onUiStateChange, selectedNodeId])

  useEffect(() => () => {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current)
  }, [])

  useEffect(() => {
    const validIds = new Set([root.id, ...aggregate.nodes.map((node) => node.id)])
    setSelectedNodeId((current) =>
      current && validIds.has(current) ? current : (aggregate.currentNode?.id ?? root.id)
    )
  }, [aggregate, root.id])

  useEffect(() => {
    if (!quickActionNodeId) return
    const target = aggregate.nodes.find((node) => node.id === quickActionNodeId)
    if (!target || (target.type !== 'TASK' && target.type !== 'DECISION')) {
      setQuickActionNodeId(null)
    }
  }, [aggregate.nodes, quickActionNodeId])

  const toggleNode = useCallback((nodeId: string): void => {
    if (currentPathRef.current.includes(nodeId)) return
    const projectKey = preferenceKeyRef.current
    const isExpanded = expandedSetRef.current.has(nodeId)
    setPreferences((current) => ({
      ...current,
      [projectKey]: { ...current[projectKey], [nodeId]: !isExpanded }
    }))
  }, [])

  const selectNode = useCallback((nodeId: string): void => {
    setSelectedNodeId(nodeId)
    const node = aggregateRef.current.nodes.find((item) => item.id === nodeId)
    setQuickActionNodeId(node?.type === 'TASK' || node?.type === 'DECISION' ? node.id : null)
  }, [])

  const runStatusAction = useCallback(async (nodeId: string): Promise<void> => {
    if (pendingNodeIdRef.current) return
    const currentAggregate = aggregateRef.current
    const node = currentAggregate.nodes.find((item) => item.id === nodeId)
    if (!node || (node.type !== 'TASK' && node.type !== 'DECISION')) return
    if (node.type === 'DECISION' && node.actionStatus !== 'COMPLETED' && !node.decisionResult) {
      setSelectedNodeId(node.id)
      setQuickActionNodeId(node.id)
      return
    }
    pendingNodeIdRef.current = node.id
    setPendingNodeId(node.id)
    setActionError(null)
    try {
      await onRunQuickActionRef.current({
        type: 'SET_STATUS',
        expectedRevision: currentAggregate.project.revision,
        nodeId: node.id,
        status: node.actionStatus === 'COMPLETED' ? 'NOT_STARTED' : 'COMPLETED',
        decisionResult: node.type === 'DECISION' ? node.decisionResult ?? undefined : undefined
      })
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : '未能保存，请重试。')
    } finally {
      pendingNodeIdRef.current = null
      setPendingNodeId(null)
    }
  }, [])

  const quickActionNode = quickActionNodeId
    ? aggregate.nodes.find((node) =>
        node.id === quickActionNodeId && (node.type === 'TASK' || node.type === 'DECISION')
      ) ?? null
    : null

  return (
    <section className={`mini-map mini-map--${sizePreset.toLowerCase()}`} aria-label="项目脉络地图">
      <div className="mini-map__scroll" ref={scrollRef}
        onScroll={(event) => {
          preservedScrollTopRef.current = event.currentTarget.scrollTop
          if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current)
          scrollTimerRef.current = setTimeout(() => {
            onUiStateChange({
              projectRevision: aggregate.project.revision,
              currentNodeId: aggregate.currentNode?.id ?? null,
              structureKey: miniStructureKey(aggregate),
              selectedNodeId,
              expandedNodeIds,
              scrollTop: preservedScrollTopRef.current
            })
          }, 400)
        }}>
        <MiniPhaseSpine phases={root.children} currentPhaseId={currentPhase?.id ?? null}
          selectedNodeId={selectedNodeId} expandedIds={expandedSet}
           currentPathIds={currentPathSet} currentNodeId={aggregate.currentNode?.id ?? null}
           goals={goals} importantMatter={importantMatter}
           onSelect={selectNode} onToggle={toggleNode}
          onStatusAction={runStatusAction} pendingNodeId={pendingNodeId} />
        {aggregate.nodes.length === 0 && (
          <p className="mini-map__empty">尚未建立项目脉络</p>
        )}
      </div>
      {pendingNodeId && <p className="mini-inline-save" role="status">保存中…</p>}
      {actionError && <p className="mini-inline-save is-error" role="alert">{actionError}</p>}
      {quickActionNode && (quickActionNode.type === 'TASK' || quickActionNode.type === 'DECISION') && (
        <MiniQuickActionPopover node={quickActionNode}
          expectedRevision={aggregate.project.revision}
          isCurrent={aggregate.currentNode?.id === quickActionNode.id}
          onClose={() => setQuickActionNodeId(null)}
          onRun={onRunQuickAction}
          onOpenInMain={onOpenNodeInMain} />
      )}
    </section>
  )
}

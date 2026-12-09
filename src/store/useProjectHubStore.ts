import { useStore } from 'zustand'

import { projectHubStore, type ProjectHubState } from './projectHubStore'

export function useProjectHubStore<T>(selector: (state: ProjectHubState) => T): T {
  return useStore(projectHubStore, selector)
}

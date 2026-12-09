import { useStore } from 'zustand'

import {
  frameworkBuilderStore,
  type FrameworkBuilderState
} from './frameworkBuilderStore'

export function useFrameworkBuilderStore<T>(
  selector: (state: FrameworkBuilderState) => T
): T {
  return useStore(frameworkBuilderStore, selector)
}

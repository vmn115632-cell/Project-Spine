import type { ProjectSpineBridge } from './models/runtime'
import type { ProjectHubBridge } from './models/project'
import type { FrameworkBuilderBridge } from './models/node'
import type { MainMiniWindowBridge, MiniWindowBridge } from './models/miniWindow'
import type { ProjectBlueprintImportBridge } from './models/blueprint'
import type { StorageRecoveryBridge } from './models/storageRecovery'
import type { UiStateBridge } from './models/uiState'
import type { DataLocationBridge } from './models/dataLocation'

declare global {
  interface Window {
    projectSpine: ProjectSpineBridge & ProjectHubBridge & FrameworkBuilderBridge & MainMiniWindowBridge & ProjectBlueprintImportBridge & StorageRecoveryBridge & UiStateBridge & DataLocationBridge
    projectSpineMini: MiniWindowBridge & UiStateBridge & DataLocationBridge
  }
}

export {}

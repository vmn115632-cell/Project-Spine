export const RUNTIME_HEALTH_CHANNEL = 'app:runtime-health' as const

export interface RuntimeHealth {
  status: 'ready'
  platform: string
  versions: {
    electron: string
    chrome: string
    node: string
  }
}

export interface ProjectSpineBridge {
  getRuntimeHealth: () => Promise<RuntimeHealth>
}

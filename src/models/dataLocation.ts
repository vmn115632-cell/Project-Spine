export const DATA_LOCATION_GET_CHANNEL = 'data-location:get'
export const DATA_LOCATION_SELECT_CHANNEL = 'data-location:select'
export const DATA_LOCATION_APPLY_CHANNEL = 'data-location:apply'
export const DATA_LOCATION_OPEN_CHANNEL = 'data-location:open'

export interface DataLocationInfo {
  currentRoot: string
  defaultRoot: string
  isCustom: boolean
  configFile: string
}

export interface DataLocationSelection {
  path: string
  kind: 'EMPTY' | 'EXISTING' | 'SAME'
  message: string
}

export interface ApplyDataLocationInput {
  targetPath: string
  mode: 'MIGRATE' | 'USE_EXISTING'
  confirmed: boolean
}

export interface ApplyDataLocationResult {
  status: 'RESTARTING'
  activeRoot: string
  sourcePreserved: boolean
}

export interface DataLocationBridge {
  getDataLocation: () => Promise<DataLocationInfo>
  selectDataLocation: () => Promise<DataLocationSelection | null>
  applyDataLocation: (input: ApplyDataLocationInput) => Promise<ApplyDataLocationResult>
  openDataLocation: () => Promise<void>
}

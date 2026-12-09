import type { WindowBoundsState } from '../models/uiState'

export interface DisplayWorkArea {
  x: number
  y: number
  width: number
  height: number
}

export function isVisibleWindowBounds(
  bounds: WindowBoundsState | null,
  displays: readonly DisplayWorkArea[],
  minimumVisibleArea = 80 * 80
): boolean {
  if (!bounds || bounds.width < 200 || bounds.height < 240) return false
  return displays.some((display) => {
    const width = Math.max(0, Math.min(bounds.x + bounds.width, display.x + display.width) - Math.max(bounds.x, display.x))
    const height = Math.max(0, Math.min(bounds.y + bounds.height, display.y + display.height) - Math.max(bounds.y, display.y))
    return width * height >= minimumVisibleArea
  })
}

export function recoverVisibleWindowBounds(
  bounds: WindowBoundsState,
  displays: readonly DisplayWorkArea[]
): WindowBoundsState | null {
  const fitsOneDisplay = displays.some(
    (display) => bounds.width <= display.width && bounds.height <= display.height
  )
  if (fitsOneDisplay && isVisibleWindowBounds(bounds, displays)) return bounds
  const display = displays[0]
  if (!display) return null
  const width = Math.min(Math.max(bounds.width, 200), display.width)
  const height = Math.min(Math.max(bounds.height, 240), display.height)
  return {
    x: display.x + Math.round((display.width - width) / 2),
    y: display.y + Math.round((display.height - height) / 2),
    width,
    height
  }
}

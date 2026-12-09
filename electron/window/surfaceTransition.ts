export async function switchVisibleSurface<T>(
  showTarget: () => T | Promise<T>,
  isTargetVisible: () => boolean,
  hideSource: () => void,
  isSourceVisible: () => boolean
): Promise<T> {
  const result = await showTarget()
  if (!isTargetVisible()) {
    throw new Error('目标界面未能正常显示。')
  }
  hideSource()
  if (isSourceVisible()) {
    throw new Error('来源界面未能正常隐藏。')
  }
  return result
}

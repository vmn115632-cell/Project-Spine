import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

import { switchVisibleSurface } from '../electron/window/surfaceTransition'

test('shows and confirms the target surface before hiding the source', async () => {
  const events: string[] = []
  let targetVisible = false

  const result = await switchVisibleSurface(
    async () => {
      events.push('show-target')
      targetVisible = true
      return 'ready'
    },
    () => targetVisible,
    () => events.push('hide-source'),
    () => false
  )

  assert.equal(result, 'ready')
  assert.deepEqual(events, ['show-target', 'hide-source'])
})

test('never hides the source when the target is not visible', async () => {
  let sourceHidden = false
  await assert.rejects(
    () => switchVisibleSurface(
      () => undefined,
      () => false,
      () => { sourceHidden = true },
      () => !sourceHidden
    ),
    /目标界面未能正常显示/
  )
  assert.equal(sourceHidden, false)
})

test('reports a transition failure if the source remains visible', async () => {
  await assert.rejects(
    () => switchVisibleSurface(() => undefined, () => true, () => undefined, () => true),
    /来源界面未能正常隐藏/
  )
})

test('keeps only the visible surface in the taskbar and has a bounded reveal fallback', () => {
  const main = readFileSync(resolve(process.cwd(), 'electron', 'main.ts'), 'utf8')
  const mini = readFileSync(resolve(process.cwd(), 'electron', 'window', 'miniWindowManager.ts'), 'utf8')

  assert.match(main, /skipTaskbar:\s*!showWhenReady/)
  assert.match(main, /mainWindow\.setSkipTaskbar\(true\)[\s\S]*mainWindow\.hide\(\)/)
  assert.match(main, /window\.setSkipTaskbar\(false\)[\s\S]*window\.focus\(\)[\s\S]*window\.moveTop\(\)/)
  assert.match(main, /WINDOW_REVEAL_FALLBACK_MS\s*=\s*1_500/)
  assert.match(mini, /skipTaskbar:\s*false/)
  assert.match(mini, /focusable:\s*true/)
  assert.match(mini, /setSkipTaskbar\(true\)[\s\S]*\.hide\(\)/)
  assert.match(mini, /setAlwaysOnTop\(this\.alwaysOnTop\)[\s\S]*\.restore\(\)[\s\S]*\.focus\(\)[\s\S]*\.moveTop\(\)/)
  assert.match(mini, /WINDOW_REVEAL_FALLBACK_MS\s*=\s*1_500/)
})

test('keeps Main fixed and gives Mini one navigator scrollbar with fixed-center status points', () => {
  const mainCss = readFileSync(resolve(process.cwd(), 'src', 'styles.css'), 'utf8')
  const miniCss = readFileSync(resolve(process.cwd(), 'src', 'mini.css'), 'utf8')

  assert.match(mainCss, /\.builder-header\.editor-toolbar\s*\{[^}]*height:\s*48px/s)
  assert.match(mainCss, /\.editor-breadcrumb-bar\s*\{[^}]*height:\s*36px/s)
  assert.match(mainCss, /\.editor-pane\s*\{[^}]*overflow:\s*auto/s)
  assert.match(mainCss, /\.tree-node__disclosure\s*\{[^}]*display:\s*inline-flex[^}]*width:\s*28px[^}]*height:\s*28px[^}]*flex:\s*0 0 28px[^}]*align-items:\s*center[^}]*justify-content:\s*center/s)
  assert.match(mainCss, /\.editor-structure-pane \.tree-node__disclosure\s*\{[^}]*width:\s*28px[^}]*height:\s*28px[^}]*margin-inline:\s*-3px/s)
  assert.match(miniCss, /\.mini-map__scroll\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s)
  assert.match(miniCss, /\.mini-phase-section\s*\{[^}]*overflow:\s*visible/s)
  assert.match(miniCss, /\.mini-phase-row\s*\{[^}]*min-height:\s*34px[^}]*align-items:\s*center/s)
  assert.match(miniCss, /\.mini-phase-select\s*\{[^}]*min-height:\s*34px[^}]*flex:\s*1/s)
  assert.match(miniCss, /\.mini-phase-toggle\s*\{[^}]*width:\s*28px[^}]*height:\s*34px/s)
  assert.match(miniCss, /\.mini-phase-point\s*\{[^}]*width:\s*14px[^}]*height:\s*14px/s)
  assert.match(miniCss, /\.mini-phase-point-slot\s*\{[^}]*width:\s*16px[^}]*height:\s*18px/s)
  assert.match(miniCss, /\.mini-tree-row\s*\{[^}]*min-height:\s*28px[^}]*margin-left:\s*var\(--node-x\)/s)
  assert.match(miniCss, /\.mini-tree-select\s*\{[^}]*min-height:\s*28px[^}]*flex:\s*1/s)
  assert.match(miniCss, /\.mini-tree-toggle, \.mini-tree-toggle-spacer\s*\{[^}]*width:\s*23px[^}]*height:\s*28px/s)
  assert.match(miniCss, /\.mini-node-status-slot\s*\{[^}]*display:\s*grid[^}]*width:\s*10px[^}]*height:\s*16px[^}]*place-items:\s*center[^}]*line-height:\s*0/s)
  assert.match(miniCss, /\.mini-node-status\s*\{[^}]*display:\s*grid[^}]*width:\s*var\(--status-size\)[^}]*height:\s*var\(--status-size\)[^}]*place-items:\s*center[^}]*line-height:\s*0/s)
  assert.match(miniCss, /\.mini-node-status\.is-doing\s*\{[^}]*border:\s*2px solid #3b78ca[^}]*background:\s*#eef5ff/s)
  assert.match(miniCss, /\.mini-done-glyph\s*\{[^}]*width:\s*68%[^}]*height:\s*68%/s)
  assert.doesNotMatch(miniCss, /\.mini-level-tracks/)
})

test('reuses one Mini to Main transition and carries only a navigation intent', () => {
  const handler = readFileSync(resolve(process.cwd(), 'electron', 'ipc', 'miniWindowHandlers.ts'), 'utf8')
  const manager = readFileSync(resolve(process.cwd(), 'electron', 'window', 'miniWindowManager.ts'), 'utf8')
  const builder = readFileSync(resolve(process.cwd(), 'src', 'features', 'framework-builder', 'FrameworkBuilder.tsx'), 'utf8')

  assert.equal((handler.match(/ipcMain\.handle\(MINI_WINDOW_OPEN_MAIN_CHANNEL/g) ?? []).length, 1)
  assert.match(handler, /MAIN_NODE_NAVIGATION_CHANNEL/)
  assert.match(handler, /aggregate\.nodes\.some\(\(node\) => node\.id === nodeId\)/)
  assert.match(manager, /if \(projectChanged\) this\.miniWindow\.webContents\.reload\(\)/)
  assert.match(builder, /revealNode\(request\.nodeId\)/)
  assert.match(builder, /setViewMode\('TREE'\)/)
  assert.match(builder, /setDetailCollapsed\(false\)/)
})

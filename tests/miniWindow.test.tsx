import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { MiniWindow } from '../src/features/mini-window/MiniWindow'
import {
  DEFAULT_WINDOW_RUNTIME_PREFERENCE,
  MINI_WINDOW_SIZE_PRESETS,
  isMiniWindowSizePreset
} from '../src/models/miniWindow'

test('defines the three bounded Mini Window size presets', () => {
  assert.deepEqual(MINI_WINDOW_SIZE_PRESETS, {
    COMPACT: { width: 320, height: 400 },
    COMFORTABLE: { width: 380, height: 560 },
    WIDE: { width: 520, height: 640 }
  })
})

test('accepts only registered Mini Window size preset names', () => {
  assert.equal(isMiniWindowSizePreset('COMPACT'), true)
  assert.equal(isMiniWindowSizePreset('COMFORTABLE'), true)
  assert.equal(isMiniWindowSizePreset('WIDE'), true)
  assert.equal(isMiniWindowSizePreset('CUSTOM'), false)
  assert.equal(isMiniWindowSizePreset({ width: 900, height: 900 }), false)
})

test('reserves one preferred startup surface without persistence', () => {
  assert.deepEqual(DEFAULT_WINDOW_RUNTIME_PREFERENCE, {
    preferredStartupMode: 'MAIN',
    windowState: {
      mainOpen: true,
      miniOpen: false,
      miniProjectId: null,
      miniSizePreset: 'COMFORTABLE',
      miniAlwaysOnTop: false
    }
  })
})

test('renders a safe Mini bootstrap state without editing actions', () => {
  const markup = renderToStaticMarkup(<MiniWindow />)

  assert.match(markup, /正在定位项目脉络/)
  assert.match(markup, /关闭迷你窗口/)
  assert.doesNotMatch(markup, /node-tree/)
  assert.doesNotMatch(markup, /设为当前节点/)
  assert.doesNotMatch(markup, /Edit|Delete|Move/)
})

test('uses one native CTA for every visible no-project affordance', () => {
  const source = readFileSync(resolve(process.cwd(), 'src', 'features', 'mini-window', 'MiniWindow.tsx'), 'utf8')
  const emptyState = source.match(/if \(!aggregate \|\| !root\) \{([\s\S]*?)\n  \}/)?.[1] ?? ''

  assert.match(emptyState, /<button[\s\S]*className="mini-bootstrap-state mini-bootstrap-state--cta"/)
  assert.match(emptyState, /aria-label="打开主界面创建或导入项目"/)
  assert.match(emptyState, /onClick=\{\(\) => void openMainWindow\(\)\}/)
  assert.match(emptyState, /＋[\s\S]*还没有项目[\s\S]*创建 \/ 导入项目/)
  assert.equal((emptyState.match(/onClick=\{\(\) => void openMainWindow\(\)\}/g) ?? []).length, 1)
})

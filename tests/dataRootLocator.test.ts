import assert from 'node:assert/strict'
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { DataRootLocator } from '../electron/storage/dataRootLocator'

test('keeps the default root compatible and rejects dangerous migration targets', () => {
  const root = join(tmpdir(), `project-spine-data-root-${process.pid}-${Date.now()}`)
  const defaultRoot = join(root, 'default')
  const install = join(root, 'install')
  const source = join(root, 'source')
  mkdirSync(defaultRoot, { recursive: true })
  mkdirSync(install, { recursive: true })
  mkdirSync(source, { recursive: true })
  try {
    const locator = new DataRootLocator(defaultRoot, install, source)
    assert.equal(locator.resolveActiveRoot().toLocaleLowerCase(), defaultRoot.toLocaleLowerCase())
    assert.equal(locator.inspectTarget(defaultRoot, defaultRoot).kind, 'SAME')
    assert.throws(() => locator.inspectTarget(join(defaultRoot, 'nested'), defaultRoot), /互相嵌套/)
    assert.throws(() => locator.inspectTarget(join(install, 'data'), defaultRoot), /安装目录/)
    assert.throws(() => locator.inspectTarget(join(source, 'data'), defaultRoot), /源码目录/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('distinguishes empty, unknown and valid existing Project Spine roots', () => {
  const root = join(tmpdir(), `project-spine-data-target-${process.pid}-${Date.now()}`)
  const defaultRoot = join(root, 'default')
  mkdirSync(defaultRoot, { recursive: true })
  const locator = new DataRootLocator(defaultRoot, join(root, 'install'), join(root, 'source'))
  try {
    const empty = join(root, 'empty target')
    mkdirSync(empty)
    assert.equal(locator.inspectTarget(empty, defaultRoot).kind, 'EMPTY')

    const unknown = join(root, 'unknown')
    mkdirSync(unknown)
    writeFileSync(join(unknown, 'foreign.txt'), 'do not overwrite')
    assert.throws(() => locator.inspectTarget(unknown, defaultRoot), /未知文件/)

    const existing = join(root, '已有 数据')
    mkdirSync(join(existing, 'data'), { recursive: true })
    writeFileSync(join(existing, 'data', 'project-spine.db'), 'placeholder')
    writeFileSync(join(existing, 'storage-meta.json'), '{}')
    assert.equal(locator.inspectTarget(existing, defaultRoot).kind, 'EXISTING')
    locator.setActiveRoot(existing)
    assert.equal(locator.resolveActiveRoot().toLocaleLowerCase(), realpathSync.native(existing).toLocaleLowerCase())
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

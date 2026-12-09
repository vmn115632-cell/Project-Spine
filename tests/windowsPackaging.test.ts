import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

const projectRoot = process.cwd()

test('freezes Windows identity, icon wiring and native packaging boundaries', () => {
  const packageJson = JSON.parse(readFileSync(resolve(projectRoot, 'package.json'), 'utf8')) as {
    productName: string
    version: string
    author: string
    scripts: Record<string, string>
    dependencies: Record<string, string>
  }
  assert.equal(packageJson.productName, 'Project Spine Preview')
  assert.equal(packageJson.version, '0.2.0-rc.2')
  assert.equal(packageJson.author, 'Mr. Vmn')
  assert.equal(packageJson.dependencies['better-sqlite3'], '13.0.3')
  assert.match(packageJson.scripts.package, /electron-builder --win dir --x64/)
  assert.match(packageJson.scripts.dist, /electron-builder --win nsis --x64/)

  const configuration = readFileSync(resolve(projectRoot, 'electron-builder.yml'), 'utf8')
  assert.match(configuration, /^appId: com\.vmn\.projectspine\.preview$/m)
  assert.match(configuration, /^productName: Project Spine Preview$/m)
  assert.match(configuration, /asarUnpack:[\s\S]*node_modules\/better-sqlite3\/\*\*\/\*/)
  assert.match(configuration, /^npmRebuild: false$/m)
  assert.match(configuration, /^\s+oneClick: false$/m)
  assert.match(configuration, /^\s+allowToChangeInstallationDirectory: true$/m)
  assert.match(configuration, /^\s+signExecutable: false$/m)
  assert.match(configuration, /^\s+icon: resources\/project-spine\.ico$/m)
  assert.match(configuration, /^\s+installerIcon: resources\/project-spine\.ico$/m)
  assert.match(configuration, /^\s+shortcutName: Project Spine Preview$/m)
  assert.match(configuration, /^\s+uninstallDisplayName: Project Spine Preview$/m)

  const mainSource = readFileSync(resolve(projectRoot, 'electron', 'main.ts'), 'utf8')
  const miniManager = readFileSync(resolve(projectRoot, 'electron', 'window', 'miniWindowManager.ts'), 'utf8')
  assert.match(mainSource, /app\.setAppUserModelId\('com\.vmn\.projectspine\.preview'\)/)
  assert.match(mainSource, /app\.setName\('Project Spine Preview'\)/)
  assert.match(mainSource, /icon: applicationIconPath/)
  assert.match(mainSource, /iconPath: applicationIconPath/)
  assert.match(mainSource, /const PACKAGED_RENDERER_RETRY_DELAY_MS = 5_000/)
  assert.match(mainSource, /webContents\.once\('did-finish-load'/)
  assert.match(mainSource, /if \(!rendererLoaded && !window\.isDestroyed\(\)\) loadPackagedRenderer\(\)/)
  assert.match(miniManager, /icon: this\.options\.iconPath/)
})

test('ships the required multi-resolution Windows icon frames', () => {
  const icon = readFileSync(resolve(projectRoot, 'resources', 'project-spine.ico'))
  assert.equal(icon.readUInt16LE(0), 0)
  assert.equal(icon.readUInt16LE(2), 1)
  const count = icon.readUInt16LE(4)
  assert.equal(count, 7)
  const sizes = Array.from({ length: count }, (_, index) => {
    const width = icon[6 + index * 16]
    return width === 0 ? 256 : width
  })
  assert.deepEqual(sizes, [16, 24, 32, 48, 64, 128, 256])
})

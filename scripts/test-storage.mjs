import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import electron from 'electron'

const testEntry = fileURLToPath(new URL('../.storage-test-out/tests/sqliteFoundation.electron.js', import.meta.url))
const result = spawnSync(electron, [testEntry], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: 'inherit',
  windowsHide: true
})

if (result.error) throw result.error
if (result.status !== 0) {
  console.error(`SQLite suite exited with ${result.status ?? result.signal}`)
  process.exitCode = 1
}

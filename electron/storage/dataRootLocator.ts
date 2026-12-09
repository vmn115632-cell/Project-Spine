import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  fsyncSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
  unlinkSync
} from 'node:fs'
import { dirname, isAbsolute, normalize, parse, relative, resolve } from 'node:path'

export interface DataRootConfigV1 {
  version: 1
  dataRoot: string
}

export class DataRootUnavailableError extends Error {
  constructor(readonly dataRoot: string) {
    super(`业务数据目录不可访问：${dataRoot}`)
    this.name = 'DataRootUnavailableError'
  }
}

export class DataRootLocator {
  readonly configFile: string
  readonly migrationStateFile: string

  constructor(
    readonly defaultRoot: string,
    readonly installDirectory: string,
    readonly sourceDirectory: string
  ) {
    this.configFile = resolve(defaultRoot, 'data-location.json')
    this.migrationStateFile = resolve(defaultRoot, 'data-location-migration.json')
  }

  resolveActiveRoot(): string {
    if (!existsSync(this.configFile)) return normalize(resolve(this.defaultRoot))
    let value: unknown
    try {
      value = JSON.parse(readFileSync(this.configFile, 'utf8'))
    } catch {
      throw new Error('数据位置配置损坏，请重新定位业务数据目录。')
    }
    if (!isConfig(value)) throw new Error('数据位置配置版本不受支持。')
    const target = normalize(resolve(value.dataRoot))
    if (!existsSync(target)) throw new DataRootUnavailableError(target)
    try {
      return realpathSync.native(target)
    } catch {
      throw new DataRootUnavailableError(target)
    }
  }

  inspectTarget(rawTarget: string, currentRoot: string): { path: string; kind: 'EMPTY' | 'EXISTING' | 'SAME' } {
    if (typeof rawTarget !== 'string' || !isAbsolute(rawTarget)) throw new Error('请选择完整的本机目录路径。')
    const target = normalize(resolve(rawTarget))
    const source = normalize(resolve(currentRoot))
    if (samePath(target, source)) return { path: target, kind: 'SAME' }
    if (samePath(target, parse(target).root)) throw new Error('不能把磁盘根目录直接作为业务数据目录。')
    if (isNested(target, source) || isNested(source, target)) throw new Error('源目录与目标目录不能互相嵌套。')
    if (isNested(target, this.installDirectory) || samePath(target, this.installDirectory)) {
      throw new Error('业务数据目录不能位于程序安装目录内。')
    }
    if (isNested(target, this.sourceDirectory) || samePath(target, this.sourceDirectory)) {
      throw new Error('业务数据目录不能位于源码目录内。')
    }
    if (!existsSync(target)) return { path: target, kind: 'EMPTY' }
    const entries = readdirSync(target, { withFileTypes: true })
    if (entries.length === 0) return { path: target, kind: 'EMPTY' }
    if (existsSync(resolve(target, 'data', 'project-spine.db')) && existsSync(resolve(target, 'storage-meta.json'))) {
      return { path: target, kind: 'EXISTING' }
    }
    throw new Error('目标目录包含未知文件。请新建专用空目录，或选择有效的 Project Spine 数据目录。')
  }

  writeMigrationState(sourceRoot: string, targetRoot: string, status: 'COPYING' | 'VERIFIED'): void {
    this.writeJson(this.migrationStateFile, { version: 1, sourceRoot, targetRoot, status, updatedAt: Date.now() })
  }

  setActiveRoot(dataRoot: string): void {
    this.writeJson(this.configFile, { version: 1, dataRoot: normalize(resolve(dataRoot)) } satisfies DataRootConfigV1)
  }

  clearMigrationState(): void {
    if (existsSync(this.migrationStateFile)) unlinkSync(this.migrationStateFile)
  }

  private writeJson(filePath: string, value: unknown): void {
    mkdirSync(dirname(filePath), { recursive: true })
    const temporary = `${filePath}.tmp`
    const handle = openSync(temporary, 'w')
    try {
      writeFileSync(handle, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
      fsyncSync(handle)
    } finally {
      closeSync(handle)
    }
    renameSync(temporary, filePath)
  }
}

function isConfig(value: unknown): value is DataRootConfigV1 {
  return typeof value === 'object' && value !== null && 'version' in value && value.version === 1 &&
    'dataRoot' in value && typeof value.dataRoot === 'string' && isAbsolute(value.dataRoot)
}

function samePath(left: string, right: string): boolean {
  return normalize(resolve(left)).toLocaleLowerCase() === normalize(resolve(right)).toLocaleLowerCase()
}

function isNested(candidate: string, parent: string): boolean {
  const value = relative(resolve(parent), resolve(candidate))
  return value.length > 0 && !value.startsWith('..') && !isAbsolute(value)
}

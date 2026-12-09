import {
  UI_STATE_VERSION,
  createDefaultWorkspaceUiState,
  normalizeWorkspaceUiState,
  type WorkspaceUiStateV1
} from '../../src/models/uiState'
import type { SqliteStorage } from './sqlite/sqliteStorage'

const WORKSPACE_KEY = 'workspace'

export interface UiStateRepository {
  load(): Promise<WorkspaceUiStateV1>
  save(state: WorkspaceUiStateV1): Promise<void>
}

export class SqliteUiStateRepository implements UiStateRepository {
  constructor(private readonly storage: SqliteStorage) {}

  async load(): Promise<WorkspaceUiStateV1> {
    try {
      return this.storage.read((database) => {
        const row = database
          .prepare('SELECT ui_version, payload_json FROM ui_state WHERE key = ?')
          .get(WORKSPACE_KEY) as { ui_version: number; payload_json: string } | undefined
        if (!row || row.ui_version !== UI_STATE_VERSION) return createDefaultWorkspaceUiState()
        return normalizeWorkspaceUiState(JSON.parse(row.payload_json) as unknown)
      })
    } catch {
      return createDefaultWorkspaceUiState()
    }
  }

  async save(state: WorkspaceUiStateV1): Promise<void> {
    await this.storage.executeAsyncTransaction([{
      sql: `
        INSERT INTO ui_state (key, ui_version, payload_json, updated_at)
        VALUES (@key, @ui_version, @payload_json, @updated_at)
        ON CONFLICT(key) DO UPDATE SET
          ui_version = excluded.ui_version,
          payload_json = excluded.payload_json,
          updated_at = excluded.updated_at
      `,
      parameters: {
        key: WORKSPACE_KEY,
        ui_version: UI_STATE_VERSION,
        payload_json: JSON.stringify(state),
        updated_at: Date.now()
      }
    }], 'ui')
  }
}

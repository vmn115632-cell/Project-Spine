import { defineMigration, type Migration } from '../migration'

export const UI_STATE_MIGRATION: Migration = defineMigration(
  3,
  'add_ui_state',
  `
    CREATE TABLE ui_state (
      key TEXT PRIMARY KEY,
      ui_version INTEGER NOT NULL CHECK (ui_version > 0),
      payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
      updated_at INTEGER NOT NULL CHECK (updated_at >= 0)
    ) STRICT;
  `
)

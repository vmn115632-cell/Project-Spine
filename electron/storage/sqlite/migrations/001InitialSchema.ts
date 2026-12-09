import { defineMigration, type Migration } from '../migration'

const initialSchemaSql = `
  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
    goal TEXT,
    status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'COMPLETED', 'ARCHIVED')),
    is_starred INTEGER NOT NULL DEFAULT 0 CHECK (is_starred IN (0, 1)),
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
    archived_from_status TEXT CHECK (archived_from_status IN ('ACTIVE', 'COMPLETED')),
    created_at INTEGER NOT NULL CHECK (created_at >= 0),
    updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
    last_completed_at INTEGER CHECK (last_completed_at IS NULL OR last_completed_at >= created_at),
    last_archived_at INTEGER CHECK (last_archived_at IS NULL OR last_archived_at >= created_at),
    CHECK (
      (status = 'ARCHIVED' AND archived_from_status IS NOT NULL) OR
      (status <> 'ARCHIVED' AND archived_from_status IS NULL)
    )
  ) STRICT;

  CREATE TABLE nodes (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    parent_id TEXT,
    type TEXT NOT NULL CHECK (type IN ('PHASE', 'MODULE', 'TASK', 'DECISION')),
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
    description TEXT,
    checklist_items_json TEXT NOT NULL DEFAULT '[]'
      CHECK (json_valid(checklist_items_json) AND json_type(checklist_items_json) = 'array'),
    outputs_json TEXT NOT NULL DEFAULT '[]'
      CHECK (json_valid(outputs_json) AND json_type(outputs_json) = 'array'),
    definition_of_done TEXT,
    notes TEXT,
    sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
    action_status TEXT CHECK (action_status IN ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED')),
    blocked_reason TEXT,
    started_at INTEGER CHECK (started_at IS NULL OR started_at >= 0),
    completed_at INTEGER CHECK (completed_at IS NULL OR completed_at >= 0),
    decision_result TEXT,
    decision_result_updated_at INTEGER CHECK (
      decision_result_updated_at IS NULL OR decision_result_updated_at >= 0
    ),
    created_at INTEGER NOT NULL CHECK (created_at >= 0),
    updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
    UNIQUE (id, project_id),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id, project_id) REFERENCES nodes(id, project_id) ON DELETE CASCADE,
    CHECK ((type = 'PHASE' AND parent_id IS NULL) OR (type <> 'PHASE' AND parent_id IS NOT NULL)),
    CHECK (
      (type IN ('PHASE', 'MODULE') AND action_status IS NULL) OR
      (type IN ('TASK', 'DECISION') AND action_status IS NOT NULL)
    ),
    CHECK (
      (action_status = 'BLOCKED' AND length(trim(blocked_reason)) > 0) OR
      (action_status IS NOT 'BLOCKED' AND blocked_reason IS NULL)
    ),
    CHECK (
      (type = 'TASK' AND decision_result IS NULL AND decision_result_updated_at IS NULL) OR
      type <> 'TASK'
    ),
    CHECK (
      type <> 'DECISION' OR action_status <> 'COMPLETED' OR length(trim(decision_result)) > 0
    )
  ) STRICT;

  CREATE UNIQUE INDEX nodes_phase_sort_unique
    ON nodes(project_id, sort_order)
    WHERE parent_id IS NULL;

  CREATE UNIQUE INDEX nodes_child_sort_unique
    ON nodes(project_id, parent_id, sort_order)
    WHERE parent_id IS NOT NULL;

  CREATE UNIQUE INDEX nodes_one_current_per_project
    ON nodes(project_id)
    WHERE action_status = 'IN_PROGRESS';

  CREATE INDEX nodes_project_index ON nodes(project_id);
  CREATE INDEX nodes_children_index ON nodes(project_id, parent_id, sort_order);
`

export const INITIAL_SCHEMA_MIGRATION: Migration = defineMigration(
  1,
  'initial_project_and_node_schema',
  initialSchemaSql
)

import type { Migration } from '../migration'
import { INITIAL_SCHEMA_MIGRATION } from './001InitialSchema'
import { DOMAIN_VALIDATION_MIGRATION } from './002DomainValidation'
import { UI_STATE_MIGRATION } from './003UiState'

export const SQLITE_MIGRATIONS: readonly Migration[] = [
  INITIAL_SCHEMA_MIGRATION,
  DOMAIN_VALIDATION_MIGRATION,
  UI_STATE_MIGRATION
]

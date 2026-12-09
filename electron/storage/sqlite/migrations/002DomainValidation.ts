import { defineMigration, type Migration } from '../migration'

const projectValidationBody = `
    SELECT CASE WHEN length(trim(NEW.name)) NOT BETWEEN 1 AND 80
      THEN RAISE(ABORT, 'project name invalid') END;
    SELECT CASE WHEN NEW.goal IS NOT NULL AND length(NEW.goal) > 500
      THEN RAISE(ABORT, 'project goal invalid') END;
`

const nodeValidationBody = `
    SELECT CASE WHEN length(trim(NEW.title)) NOT BETWEEN 1 AND 120
      THEN RAISE(ABORT, 'node title invalid') END;
    SELECT CASE WHEN NEW.description IS NOT NULL AND length(NEW.description) > 1000
      THEN RAISE(ABORT, 'node description invalid') END;
    SELECT CASE WHEN NEW.definition_of_done IS NOT NULL AND length(NEW.definition_of_done) > 2000
      THEN RAISE(ABORT, 'node definition of done invalid') END;
    SELECT CASE WHEN NEW.notes IS NOT NULL AND length(NEW.notes) > 5000
      THEN RAISE(ABORT, 'node notes invalid') END;
    SELECT CASE WHEN NEW.blocked_reason IS NOT NULL AND length(NEW.blocked_reason) > 500
      THEN RAISE(ABORT, 'node blocked reason too long') END;
    SELECT CASE WHEN
      (NEW.action_status = 'BLOCKED' AND (NEW.blocked_reason IS NULL OR length(trim(NEW.blocked_reason)) = 0)) OR
      (NEW.action_status IS NOT 'BLOCKED' AND NEW.blocked_reason IS NOT NULL)
      THEN RAISE(ABORT, 'node blocked reason invalid') END;
    SELECT CASE WHEN NEW.decision_result IS NOT NULL AND length(NEW.decision_result) > 1000
      THEN RAISE(ABORT, 'node decision result too long') END;
    SELECT CASE WHEN
      (NEW.type <> 'DECISION' AND (NEW.decision_result IS NOT NULL OR NEW.decision_result_updated_at IS NOT NULL)) OR
      (
        NEW.type = 'DECISION' AND NOT (
          (NEW.decision_result IS NULL AND NEW.decision_result_updated_at IS NULL) OR
          (
            NEW.decision_result IS NOT NULL AND
            length(trim(NEW.decision_result)) > 0 AND
            NEW.decision_result_updated_at IS NOT NULL
          )
        )
      )
      THEN RAISE(ABORT, 'node decision fields invalid') END;
    SELECT CASE WHEN
      NEW.type = 'DECISION' AND
      NEW.action_status = 'COMPLETED' AND
      (NEW.decision_result IS NULL OR length(trim(NEW.decision_result)) = 0)
      THEN RAISE(ABORT, 'completed decision result required') END;
`

const domainValidationSql = `
  CREATE TRIGGER projects_domain_validation_insert
  BEFORE INSERT ON projects
  BEGIN
${projectValidationBody}  END;

  CREATE TRIGGER projects_domain_validation_update
  BEFORE UPDATE ON projects
  BEGIN
${projectValidationBody}  END;

  CREATE TRIGGER nodes_domain_validation_insert
  BEFORE INSERT ON nodes
  BEGIN
${nodeValidationBody}  END;

  CREATE TRIGGER nodes_domain_validation_update
  BEFORE UPDATE ON nodes
  BEGIN
${nodeValidationBody}  END;
`

export const DOMAIN_VALIDATION_MIGRATION: Migration = defineMigration(
  2,
  'tighten_domain_validation',
  domainValidationSql
)

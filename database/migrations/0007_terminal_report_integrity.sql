-- Keep reviewed report history immutable and prevent destructive removal.
CREATE TRIGGER IF NOT EXISTS executive_reports_terminal_state_immutable
BEFORE UPDATE OF status ON executive_reports
WHEN OLD.status IN ('approved','rejected','superseded') AND NEW.status <> OLD.status
BEGIN SELECT RAISE(ABORT,'terminal report state is immutable'); END;

CREATE TRIGGER IF NOT EXISTS executive_reports_terminal_content_immutable
BEFORE UPDATE OF content,content_hash,version ON executive_reports
WHEN OLD.status IN ('approved','rejected','superseded')
BEGIN SELECT RAISE(ABORT,'terminal report content is immutable'); END;

CREATE TRIGGER IF NOT EXISTS executive_reports_no_delete
BEFORE DELETE ON executive_reports
BEGIN SELECT RAISE(ABORT,'executive reports are retained for audit integrity'); END;

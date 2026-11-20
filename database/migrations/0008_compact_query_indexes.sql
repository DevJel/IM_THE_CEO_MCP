-- Replace broad/overlapping indexes with access-path and partial indexes.
-- No business rows are changed or deleted.
DROP INDEX IF EXISTS idx_report_reviews_version;
DROP INDEX IF EXISTS idx_decisions_status_created;
DROP INDEX IF EXISTS idx_goals_status_target;
DROP INDEX IF EXISTS idx_inbox_status_created;
DROP INDEX IF EXISTS idx_notifications_unread_created;
DROP INDEX IF EXISTS idx_projects_status_target;
DROP INDEX IF EXISTS idx_risks_status_severity;
DROP INDEX IF EXISTS idx_agenda_starts_status;
DROP INDEX IF EXISTS idx_lessons_status_approved;
DROP INDEX IF EXISTS idx_private_memory_owner_updated;

CREATE INDEX IF NOT EXISTS idx_agenda_starts ON executive_agenda(starts_at);
CREATE INDEX IF NOT EXISTS idx_decisions_created ON executive_decisions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_goals_created ON strategic_goals(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_projects_created ON projects(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbox_open_created ON executive_inbox(created_at DESC) WHERE status!='closed';
CREATE INDEX IF NOT EXISTS idx_notifications_unread_created ON executive_notifications(created_at DESC) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_risks_open_created ON risk_register(created_at DESC) WHERE status!='closed';
CREATE INDEX IF NOT EXISTS idx_lessons_approved ON organizational_lessons(approved_at DESC) WHERE status='approved';
CREATE INDEX IF NOT EXISTS idx_private_memory_updated ON ceo_private_memory(updated_at DESC) WHERE owner_role='ceo';

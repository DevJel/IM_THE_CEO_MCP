-- Query efficiency and review integrity hardening.
-- Non-destructive: indexes only; no existing records are deleted or rewritten.
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON executive_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbox_status_created ON executive_inbox(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_status_created ON executive_decisions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_goals_status_target ON strategic_goals(status, target_date);
CREATE INDEX IF NOT EXISTS idx_projects_status_target ON projects(status, target_date);
CREATE INDEX IF NOT EXISTS idx_risks_status_severity ON risk_register(status, severity);
CREATE INDEX IF NOT EXISTS idx_notifications_unread_created ON executive_notifications(read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agenda_starts_status ON executive_agenda(starts_at, status);
CREATE INDEX IF NOT EXISTS idx_lessons_status_approved ON organizational_lessons(status, approved_at DESC);
CREATE INDEX IF NOT EXISTS idx_private_memory_owner_updated ON ceo_private_memory(owner_role, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_review_one_decision_per_reviewer ON report_reviews(report_id, report_version, content_hash, reviewer_role);

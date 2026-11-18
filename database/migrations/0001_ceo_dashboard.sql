-- CEO Dashboard database schema, SQLite/libSQL
-- Applied to ceo-dashboard in aws-ap-southeast-2.
-- Append-only audit records and hash-bound dual reviews are enforced in the API.

CREATE TABLE IF NOT EXISTS ceo_private_memory (
  id TEXT PRIMARY KEY, owner_role TEXT NOT NULL CHECK(owner_role='ceo'),
  category TEXT NOT NULL, content TEXT NOT NULL, sensitivity TEXT NOT NULL DEFAULT 'private',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS executive_reports (
  id TEXT PRIMARY KEY, department TEXT, report_type TEXT NOT NULL, version INTEGER NOT NULL,
  content TEXT NOT NULL, content_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending_review','approved','rejected','superseded')),
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(id,version)
);
CREATE TABLE IF NOT EXISTS report_reviews (
  id TEXT PRIMARY KEY, report_id TEXT NOT NULL, report_version INTEGER NOT NULL, content_hash TEXT NOT NULL,
  reviewer_role TEXT NOT NULL CHECK(reviewer_role IN ('general_manager','work_quality_checker')),
  decision TEXT NOT NULL CHECK(decision IN ('approved','rejected','changes_requested')),
  rationale TEXT NOT NULL, evidence_json TEXT NOT NULL DEFAULT '[]',
  reviewed_by TEXT NOT NULL, reviewed_at TEXT NOT NULL,
  FOREIGN KEY(report_id) REFERENCES executive_reports(id)
);
CREATE INDEX IF NOT EXISTS idx_report_reviews_version ON report_reviews(report_id,report_version,content_hash,reviewer_role);
CREATE TABLE IF NOT EXISTS executive_decisions (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL,
  risk_level TEXT NOT NULL, requested_by TEXT NOT NULL, decision_by TEXT, decision_note TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY, subject_type TEXT NOT NULL, subject_id TEXT NOT NULL, requested_action TEXT NOT NULL,
  status TEXT NOT NULL, required_roles_json TEXT NOT NULL, requested_by TEXT NOT NULL, decided_by TEXT,
  decision_note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS directives (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, target_scope TEXT NOT NULL, status TEXT NOT NULL,
  issued_by TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS strategic_goals (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, owner_department TEXT, status TEXT NOT NULL,
  target_date TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, owner_department TEXT, status TEXT NOT NULL,
  health TEXT NOT NULL, target_date TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS risk_register (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, severity TEXT NOT NULL,
  likelihood TEXT NOT NULL, status TEXT NOT NULL, owner_department TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS executive_inbox (
  id TEXT PRIMARY KEY, source TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  priority TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS executive_notifications (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, severity TEXT NOT NULL,
  read_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS executive_agenda (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT,
  location TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS organizational_lessons (
  id TEXT PRIMARY KEY, source_report_id TEXT, lesson TEXT NOT NULL, evidence_json TEXT NOT NULL DEFAULT '[]',
  outcome TEXT, status TEXT NOT NULL CHECK(status IN ('proposed','reviewed','approved','rejected')),
  approved_by TEXT, approved_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY, actor TEXT NOT NULL, actor_role TEXT NOT NULL, action TEXT NOT NULL,
  subject_type TEXT NOT NULL, subject_id TEXT, outcome TEXT NOT NULL, metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_events_no_update BEFORE UPDATE ON audit_events
BEGIN SELECT RAISE(ABORT,'audit_events is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_events_no_delete BEFORE DELETE ON audit_events
BEGIN SELECT RAISE(ABORT,'audit_events is append-only'); END;
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL
);

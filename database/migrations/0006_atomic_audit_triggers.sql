-- Write-side audit events are emitted inside the same SQLite statement transaction.
-- The audit append-only triggers from migration 0001 remain active.
CREATE TRIGGER IF NOT EXISTS audit_report_submission
AFTER INSERT ON executive_reports
BEGIN
  INSERT INTO audit_events(id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at)
  VALUES(lower(hex(randomblob(16))),NEW.created_by,'ceo','report.submit','report',NEW.id,'pending_review',
    json_object('version',NEW.version,'content_hash',NEW.content_hash),NEW.created_at);
END;

CREATE TRIGGER IF NOT EXISTS audit_report_review
AFTER INSERT ON report_reviews
BEGIN
  INSERT INTO audit_events(id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at)
  VALUES(lower(hex(randomblob(16))),NEW.reviewed_by,NEW.reviewer_role,'report.review','report',NEW.report_id,NEW.decision,
    json_object('version',NEW.report_version,'content_hash',NEW.content_hash),NEW.reviewed_at);
END;

CREATE TRIGGER IF NOT EXISTS audit_report_status_change
AFTER UPDATE OF status ON executive_reports
WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO audit_events(id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at)
  VALUES(lower(hex(randomblob(16))), 'mcp-governance-engine','system','report.status_change','report',NEW.id,NEW.status,
    json_object('version',NEW.version,'content_hash',NEW.content_hash),NEW.updated_at);
END;

CREATE TRIGGER IF NOT EXISTS audit_ceo_private_memory_create
AFTER INSERT ON ceo_private_memory
BEGIN
  INSERT INTO audit_events(id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at)
  VALUES(lower(hex(randomblob(16))),'ceo','ceo','memory.create','ceo_private_memory',NEW.id,'created',
    json_object('category',NEW.category,'sensitivity',NEW.sensitivity),NEW.created_at);
END;

CREATE TRIGGER IF NOT EXISTS audit_diole_lesson_approval
AFTER INSERT ON organizational_lessons
WHEN NEW.status='approved'
BEGIN
  INSERT INTO audit_events(id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at)
  VALUES(lower(hex(randomblob(16))),NEW.approved_by,'ceo','learning.approve','organizational_lesson',NEW.id,'approved',
    json_object('source_report_id',NEW.source_report_id),NEW.approved_at);
END;

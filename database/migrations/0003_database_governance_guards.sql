-- Database-enforced governance: immutable reviews and dual-approval publication.
CREATE TRIGGER IF NOT EXISTS report_reviews_guard_insert
BEFORE INSERT ON report_reviews
WHEN NOT EXISTS (
  SELECT 1 FROM executive_reports r
  WHERE r.id=NEW.report_id AND r.version=NEW.report_version
    AND r.content_hash=NEW.content_hash AND r.status='pending_review'
)
BEGIN SELECT RAISE(ABORT,'review must match a pending report version and hash'); END;

CREATE TRIGGER IF NOT EXISTS report_reviews_no_update
BEFORE UPDATE ON report_reviews
BEGIN SELECT RAISE(ABORT,'report reviews are immutable'); END;

CREATE TRIGGER IF NOT EXISTS report_reviews_no_delete
BEFORE DELETE ON report_reviews
BEGIN SELECT RAISE(ABORT,'report reviews are immutable'); END;

CREATE TRIGGER IF NOT EXISTS executive_reports_require_dual_approval
BEFORE UPDATE OF status ON executive_reports
WHEN NEW.status='approved' AND (
  SELECT COUNT(DISTINCT reviewer_role) FROM report_reviews
  WHERE report_id=NEW.id AND report_version=NEW.version
    AND content_hash=NEW.content_hash AND decision='approved'
) < 2
BEGIN SELECT RAISE(ABORT,'GM and WQC must approve the same report version and hash'); END;

CREATE TRIGGER IF NOT EXISTS executive_reports_approved_content_immutable
BEFORE UPDATE OF content,content_hash,version ON executive_reports
WHEN OLD.status='approved'
BEGIN SELECT RAISE(ABORT,'approved report content and version are immutable'); END;

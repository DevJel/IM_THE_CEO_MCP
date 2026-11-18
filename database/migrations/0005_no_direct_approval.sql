-- Prevent direct insertion of an already-approved report.
CREATE TRIGGER IF NOT EXISTS executive_reports_no_direct_approved_insert
BEFORE INSERT ON executive_reports
WHEN NEW.status='approved'
BEGIN SELECT RAISE(ABORT,'reports must enter pending review before approval'); END;

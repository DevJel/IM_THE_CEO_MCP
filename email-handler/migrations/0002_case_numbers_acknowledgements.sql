-- Additive CEO Email Handler case numbering and acknowledgement audit.
ALTER TABLE email_cases ADD COLUMN ticket_number TEXT;
ALTER TABLE email_cases ADD COLUMN acknowledgement_status TEXT NOT NULL DEFAULT 'not_queued';
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_cases_ticket_number ON email_cases(ticket_number);

CREATE TABLE IF NOT EXISTS email_acknowledgements (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL UNIQUE REFERENCES email_cases(id),
  ticket_number TEXT NOT NULL UNIQUE,
  recipient_hash TEXT NOT NULL,
  department TEXT NOT NULL,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  plain_text TEXT NOT NULL,
  html_body TEXT NOT NULL,
  bcc_recipient_hash TEXT,
  status TEXT NOT NULL CHECK(status IN ('pending','sent','failed','suppressed')),
  provider_message_id TEXT,
  error_code TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_email_acknowledgements_status ON email_acknowledgements(status,created_at);

-- Bounded idempotency retention: the API keeps retry responses for 30 days.
CREATE INDEX IF NOT EXISTS idx_idempotency_created ON idempotency_keys(created_at);

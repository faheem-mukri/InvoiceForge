-- Baseline schema migration marker.
-- Ensures legacy columns added in V2 hardening exist idempotently.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_invoices_overdue_due
  ON invoices(user_id, due_date)
  WHERE status = 'SENT' AND deleted_at IS NULL AND due_date IS NOT NULL;

-- Adds business brand_color and recurring_invoices table.
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS brand_color TEXT NOT NULL DEFAULT '#0f172a';

CREATE TABLE IF NOT EXISTS recurring_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  client_id UUID,
  title TEXT NOT NULL,
  frequency TEXT NOT NULL CHECK (frequency IN ('WEEKLY', 'MONTHLY', 'QUARTERLY')),
  next_run_at DATE NOT NULL,
  last_run_at TIMESTAMP,
  auto_send BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  template_data JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now(),
  deleted_at TIMESTAMP,
  CONSTRAINT fk_recurring_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_recurring_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_recurring_due
  ON recurring_invoices(next_run_at)
  WHERE is_active = true AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_recurring_user_created
  ON recurring_invoices(user_id, created_at DESC)
  WHERE deleted_at IS NULL;

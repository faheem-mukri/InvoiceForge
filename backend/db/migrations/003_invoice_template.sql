-- 003: Add invoice_template preference to business_profiles

ALTER TABLE business_profiles
  ADD COLUMN IF NOT EXISTS invoice_template TEXT NOT NULL DEFAULT 'CLASSIC';

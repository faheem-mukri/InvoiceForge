-- 004: Idempotent catch-up migration for v1.0.0 -> v2.0 databases.
-- Ensures all columns, constraints, and indexes added in schema.sql exist even
-- when upgrading an existing production database via `npm run db:migrate`.

-- Business profile logo & reusable invoice defaults
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS logo_data TEXT;
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS logo_mime VARCHAR(50);
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS default_tax_type TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS default_tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS default_payment_terms TEXT;
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS default_notes TEXT;
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS default_terms TEXT;

-- Additional payment options on payment_settings
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_email TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_link TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_account_holder TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_email TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_iban TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_routing TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS razorpay_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS razorpay_payment_link TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS cheque_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS cheque_payable_to TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS custom_link_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS custom_link_label TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS custom_link_url TEXT;

-- Invoice archiving support (fixes GET /dashboard and archived_at queries on upgraded DBs)
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP;

-- Expand payment method & provider CHECK constraints idempotently
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_settings_default_method_check') THEN
    ALTER TABLE payment_settings DROP CONSTRAINT payment_settings_default_method_check;
  END IF;
  ALTER TABLE payment_settings ADD CONSTRAINT payment_settings_default_method_check
    CHECK (default_method IN ('CASH', 'BANK_TRANSFER', 'UPI', 'ONLINE', 'PAYPAL', 'WISE', 'RAZORPAY', 'CHEQUE', 'PAYMENT_LINK'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_payment_method_check') THEN
    ALTER TABLE invoices DROP CONSTRAINT invoices_payment_method_check;
  END IF;
  ALTER TABLE invoices ADD CONSTRAINT invoices_payment_method_check
    CHECK (payment_method IN ('CASH', 'COD', 'BANK_TRANSFER', 'ONLINE', 'UPI', 'CARD', 'PAYPAL', 'WISE', 'RAZORPAY', 'CHEQUE', 'PAYMENT_LINK'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_method_check') THEN
    ALTER TABLE payments DROP CONSTRAINT payments_method_check;
  END IF;
  ALTER TABLE payments ADD CONSTRAINT payments_method_check
    CHECK (method IN ('CASH', 'COD', 'BANK_TRANSFER', 'ONLINE', 'UPI', 'CARD', 'PAYPAL', 'WISE', 'RAZORPAY', 'CHEQUE', 'PAYMENT_LINK'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_provider_check') THEN
    ALTER TABLE payments DROP CONSTRAINT payments_provider_check;
  END IF;
  ALTER TABLE payments ADD CONSTRAINT payments_provider_check
    CHECK (provider IN ('STRIPE', 'MANUAL', 'PAYPAL', 'WISE', 'RAZORPAY', 'PAYMENT_LINK'));
END $$;

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_invoices_user_created ON invoices(user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_clients_user_created ON clients(user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_products_user_name ON products(user_id, name ASC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_payments_user_created ON payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_user_created ON audit_log(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_password_resets_user_id ON password_resets(user_id);

-- Connected gateway credentials & portal default gateway on payment_settings
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS razorpay_key_id TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS razorpay_key_secret TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS razorpay_webhook_secret TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS razorpay_connection_status TEXT NOT NULL DEFAULT 'NOT_CONNECTED';

ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_client_id TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_client_secret TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_webhook_id TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_mode TEXT NOT NULL DEFAULT 'sandbox';
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS paypal_connection_status TEXT NOT NULL DEFAULT 'NOT_CONNECTED';

ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_api_token TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_profile_id TEXT;
ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS wise_connection_status TEXT NOT NULL DEFAULT 'NOT_CONNECTED';

ALTER TABLE payment_settings ADD COLUMN IF NOT EXISTS portal_default_gateway TEXT;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_settings_razorpay_connection_status_check') THEN
    ALTER TABLE payment_settings DROP CONSTRAINT payment_settings_razorpay_connection_status_check;
  END IF;
  ALTER TABLE payment_settings ADD CONSTRAINT payment_settings_razorpay_connection_status_check
    CHECK (razorpay_connection_status IN ('NOT_CONNECTED', 'CONNECTED'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_settings_paypal_connection_status_check') THEN
    ALTER TABLE payment_settings DROP CONSTRAINT payment_settings_paypal_connection_status_check;
  END IF;
  ALTER TABLE payment_settings ADD CONSTRAINT payment_settings_paypal_connection_status_check
    CHECK (paypal_connection_status IN ('NOT_CONNECTED', 'CONNECTED'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_settings_paypal_mode_check') THEN
    ALTER TABLE payment_settings DROP CONSTRAINT payment_settings_paypal_mode_check;
  END IF;
  ALTER TABLE payment_settings ADD CONSTRAINT payment_settings_paypal_mode_check
    CHECK (paypal_mode IN ('sandbox', 'live'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_settings_wise_connection_status_check') THEN
    ALTER TABLE payment_settings DROP CONSTRAINT payment_settings_wise_connection_status_check;
  END IF;
  ALTER TABLE payment_settings ADD CONSTRAINT payment_settings_wise_connection_status_check
    CHECK (wise_connection_status IN ('NOT_CONNECTED', 'CONNECTED'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_settings_portal_default_gateway_check') THEN
    ALTER TABLE payment_settings DROP CONSTRAINT payment_settings_portal_default_gateway_check;
  END IF;
  ALTER TABLE payment_settings ADD CONSTRAINT payment_settings_portal_default_gateway_check
    CHECK (portal_default_gateway IN ('ONLINE', 'RAZORPAY', 'PAYPAL', 'PAYMENT_LINK'));
END $$;

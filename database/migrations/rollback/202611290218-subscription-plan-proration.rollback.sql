BEGIN;
DROP TABLE IF EXISTS platform.subscription_plan_changes;
DROP INDEX IF EXISTS platform.subscription_invoice_kind_idx;
ALTER TABLE platform.subscription_invoices DROP COLUMN IF EXISTS invoice_kind;
COMMIT;

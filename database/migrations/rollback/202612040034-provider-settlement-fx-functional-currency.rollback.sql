BEGIN;
DROP INDEX IF EXISTS billing.provider_settlement_fx_currency_date_idx;
ALTER TABLE billing.provider_settlement_batches
 DROP CONSTRAINT IF EXISTS provider_settlement_fx_snapshot_complete,
 DROP COLUMN IF EXISTS functional_currency_code,
 DROP COLUMN IF EXISTS fx_rate,
 DROP COLUMN IF EXISTS fx_rate_id,
 DROP COLUMN IF EXISTS fx_source,
 DROP COLUMN IF EXISTS functional_gross_minor,
 DROP COLUMN IF EXISTS functional_refund_minor,
 DROP COLUMN IF EXISTS functional_fee_minor,
 DROP COLUMN IF EXISTS functional_fee_tax_minor,
 DROP COLUMN IF EXISTS functional_net_minor,
 DROP COLUMN IF EXISTS functional_fx_adjustment_minor;
COMMIT;

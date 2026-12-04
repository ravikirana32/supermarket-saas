BEGIN;
ALTER TABLE billing.provider_settlement_batches
 ADD COLUMN functional_currency_code CHAR(3),
 ADD COLUMN fx_rate NUMERIC(20,12),
 ADD COLUMN fx_rate_id UUID REFERENCES finance.exchange_rates(id) ON DELETE RESTRICT,
 ADD COLUMN fx_source VARCHAR(80),
 ADD COLUMN functional_gross_minor BIGINT,
 ADD COLUMN functional_refund_minor BIGINT,
 ADD COLUMN functional_fee_minor BIGINT,
 ADD COLUMN functional_fee_tax_minor BIGINT,
 ADD COLUMN functional_net_minor BIGINT,
 ADD COLUMN functional_fx_adjustment_minor BIGINT,
 ADD CONSTRAINT provider_settlement_fx_snapshot_complete CHECK (
  (functional_currency_code IS NULL AND fx_rate IS NULL AND fx_source IS NULL
   AND functional_gross_minor IS NULL AND functional_refund_minor IS NULL
   AND functional_fee_minor IS NULL AND functional_fee_tax_minor IS NULL
   AND functional_net_minor IS NULL AND functional_fx_adjustment_minor IS NULL)
  OR
  (functional_currency_code IS NOT NULL AND fx_rate IS NOT NULL AND fx_rate>0 AND fx_source IS NOT NULL
   AND functional_gross_minor IS NOT NULL AND functional_gross_minor>=0
   AND functional_refund_minor IS NOT NULL AND functional_refund_minor>=0
   AND functional_fee_minor IS NOT NULL AND functional_fee_minor>=0
   AND functional_fee_tax_minor IS NOT NULL AND functional_fee_tax_minor>=0
   AND functional_net_minor IS NOT NULL AND functional_net_minor>=0
   AND functional_fx_adjustment_minor IS NOT NULL)
 );
CREATE INDEX provider_settlement_fx_currency_date_idx
 ON billing.provider_settlement_batches(tenant_id,functional_currency_code,settlement_date DESC)
 WHERE reconciliation_status='reconciled';
COMMIT;

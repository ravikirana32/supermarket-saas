BEGIN;
-- POS bills are a second supported redemption source. Keep the existing
-- commerce-order relationship intact while requiring exactly one source.
ALTER TABLE commerce.loyalty_redemptions
 ALTER COLUMN order_id DROP NOT NULL,
 ADD COLUMN bill_id UUID,
 ADD CONSTRAINT loyalty_redemptions_bill_fk
  FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 ADD CONSTRAINT loyalty_redemptions_single_source_check
  CHECK ((order_id IS NOT NULL)::int + (bill_id IS NOT NULL)::int = 1);
CREATE UNIQUE INDEX loyalty_redemptions_bill_unique
 ON commerce.loyalty_redemptions(tenant_id,bill_id) WHERE bill_id IS NOT NULL;
COMMIT;

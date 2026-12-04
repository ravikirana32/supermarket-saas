BEGIN;
ALTER TABLE commerce.loyalty_ledger DROP CONSTRAINT IF EXISTS loyalty_ledger_entry_type_check;
ALTER TABLE commerce.loyalty_ledger ADD CONSTRAINT loyalty_ledger_entry_type_check
 CHECK(entry_type IN ('earn','redeem','adjustment','expire','referral','transfer_out','transfer_in'));
CREATE TABLE commerce.loyalty_point_transfers(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 source_store_id UUID NOT NULL,
 target_store_id UUID NOT NULL,
 points BIGINT NOT NULL CHECK(points>0),
 redemption_value_minor_per_point BIGINT NOT NULL CHECK(redemption_value_minor_per_point>0),
 idempotency_key VARCHAR(180) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(source_store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(target_store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id),
 CHECK(source_store_id<>target_store_id)
);
CREATE INDEX loyalty_point_transfers_customer_idx ON commerce.loyalty_point_transfers(tenant_id,customer_id,created_at DESC);
CREATE FUNCTION commerce.reject_loyalty_point_transfer_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'LOYALTY_POINT_TRANSFERS_ARE_IMMUTABLE'; END $$;
CREATE TRIGGER loyalty_point_transfers_append_only BEFORE UPDATE OR DELETE ON commerce.loyalty_point_transfers
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_loyalty_point_transfer_mutation();
ALTER TABLE commerce.loyalty_point_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_point_transfers FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_point_transfers_tenant_policy ON commerce.loyalty_point_transfers
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

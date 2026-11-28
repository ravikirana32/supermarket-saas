BEGIN;
CREATE TABLE billing.exchanges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 idempotency_key varchar(120) NOT NULL,
 request_fingerprint char(64) NOT NULL,
 original_bill_id uuid NOT NULL,
 store_id uuid NOT NULL,
 adjustment_id uuid NOT NULL,
 replacement_bill_id uuid NOT NULL,
 currency_code char(3) NOT NULL,
 returned_minor bigint NOT NULL CHECK(returned_minor>=0),
 replacement_minor bigint NOT NULL CHECK(replacement_minor>=0),
 net_minor bigint NOT NULL,
 settlement_type varchar(20) NOT NULL CHECK(settlement_type IN ('customer_due','customer_refund','even')),
 quote_snapshot jsonb NOT NULL,
 result_payload jsonb NOT NULL,
 created_by uuid NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(tenant_id,adjustment_id),
 UNIQUE(tenant_id,replacement_bill_id)
);
CREATE INDEX ix_billing_exchanges_original_bill ON billing.exchanges(tenant_id,original_bill_id,created_at DESC);
ALTER TABLE billing.exchanges ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.exchanges FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_exchanges_tenant_isolation ON billing.exchanges
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMENT ON TABLE billing.exchanges IS 'Tenant-scoped durable exchange aggregate linking the original bill, return adjustment, replacement bill and server-calculated quote.';
COMMIT;

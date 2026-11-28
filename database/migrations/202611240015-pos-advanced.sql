BEGIN;
CREATE SCHEMA IF NOT EXISTS billing;
CREATE UNIQUE INDEX IF NOT EXISTS bill_lines_id_tenant_uq ON billing.bill_lines(id,tenant_id);
CREATE TABLE billing.supervisor_approvals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 action_type VARCHAR(24) NOT NULL CHECK(action_type IN ('void','return','refund','price_override','discount_override')),
 reference_type VARCHAR(24) NOT NULL, reference_id UUID NOT NULL,
 requested_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 approved_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reason_code VARCHAR(40) NOT NULL, reason TEXT NOT NULL CHECK(length(trim(reason))>=5),
 approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id)
);
CREATE TABLE billing.bill_adjustments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, store_id UUID NOT NULL,
 original_bill_id UUID NOT NULL, adjustment_number VARCHAR(80) NOT NULL,
 adjustment_type VARCHAR(16) NOT NULL CHECK(adjustment_type IN ('void','return','exchange')),
 status VARCHAR(16) NOT NULL DEFAULT 'posted' CHECK(status IN ('posted','cancelled')),
 reason_code VARCHAR(40) NOT NULL, reason TEXT NOT NULL,
 subtotal_minor BIGINT NOT NULL CHECK(subtotal_minor>=0), tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor>=0), currency_code CHAR(3) NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL, cashier_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 supervisor_approval_id UUID,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(original_bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supervisor_approval_id,tenant_id) REFERENCES billing.supervisor_approvals(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,adjustment_number), UNIQUE(tenant_id,idempotency_key), UNIQUE(id,tenant_id)
);
CREATE TABLE billing.adjustment_lines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, adjustment_id UUID NOT NULL,
 original_bill_line_id UUID NOT NULL, variant_id UUID NOT NULL, quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 disposition VARCHAR(16) NOT NULL CHECK(disposition IN ('sellable','damaged','quarantine','no_restock')),
 unit_net_minor BIGINT NOT NULL CHECK(unit_net_minor>=0), tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor=unit_net_minor+tax_minor),
 FOREIGN KEY(adjustment_id,tenant_id) REFERENCES billing.bill_adjustments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(original_bill_line_id,tenant_id) REFERENCES billing.bill_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE billing.refund_intents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, adjustment_id UUID NOT NULL,
 tender_id UUID, method VARCHAR(16) NOT NULL CHECK(method IN ('cash','upi','card','external')),
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','failed')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0), currency_code CHAR(3) NOT NULL,
 provider_code VARCHAR(60), provider_reference VARCHAR(160), idempotency_key VARCHAR(120) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), confirmed_at TIMESTAMPTZ,
 FOREIGN KEY(adjustment_id,tenant_id) REFERENCES billing.bill_adjustments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(tender_id,tenant_id) REFERENCES billing.tenders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key), UNIQUE(id,tenant_id)
);
CREATE TABLE billing.refund_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, refund_intent_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL, provider_event_id VARCHAR(160) NOT NULL,
 provider_reference VARCHAR(160) NOT NULL, payload_hash CHAR(64) NOT NULL,
 event_type VARCHAR(20) NOT NULL CHECK(event_type IN ('refund_confirmed','refund_failed')),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(refund_intent_id,tenant_id) REFERENCES billing.refund_intents(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_event_id)
);
CREATE TABLE billing.adjustment_sequences (
 tenant_id UUID NOT NULL, store_id UUID NOT NULL, business_date DATE NOT NULL,
 last_value BIGINT NOT NULL DEFAULT 0, PRIMARY KEY(tenant_id,store_id,business_date),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX adjustment_original_bill_idx ON billing.bill_adjustments(tenant_id,original_bill_id,created_at);
CREATE INDEX refund_adjustment_idx ON billing.refund_intents(tenant_id,adjustment_id,status);
CREATE OR REPLACE FUNCTION billing.reject_adjustment_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'adjustment_ledger_is_append_only'; END $$;
CREATE TRIGGER adjustment_lines_append_only BEFORE UPDATE OR DELETE ON billing.adjustment_lines
FOR EACH ROW EXECUTE FUNCTION billing.reject_adjustment_ledger_mutation();
CREATE TRIGGER refund_events_append_only BEFORE UPDATE OR DELETE ON billing.refund_events
FOR EACH ROW EXECUTE FUNCTION billing.reject_adjustment_ledger_mutation();
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['supervisor_approvals','bill_adjustments','adjustment_lines','refund_intents','refund_events','adjustment_sequences']
 LOOP
  EXECUTE format('ALTER TABLE billing.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE billing.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON billing.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('pos.supervisor.approve','Approve POS voids, returns, refunds and overrides'),
 ('billing.adjustment.create','Create bill voids, returns and exchanges'),
 ('billing.refund.manage','Create and reconcile refund intents'),
 ('billing.refund.confirm','Confirm cash refunds or trusted provider refund callbacks')
ON CONFLICT(code) DO NOTHING;
COMMIT;

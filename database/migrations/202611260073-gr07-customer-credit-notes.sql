BEGIN;

ALTER TABLE billing.tenders DROP CONSTRAINT IF EXISTS tenders_method_check;
ALTER TABLE billing.tenders ADD CONSTRAINT tenders_method_check
 CHECK(method IN ('cash','upi','card','external','store_credit'));

INSERT INTO finance.accounts(tenant_id,code,name,account_type,normal_balance,is_system)
SELECT t.id,'2310','Customer store credit liability','liability','credit',true
FROM tenant.tenants t
ON CONFLICT(tenant_id,code) DO NOTHING;

CREATE TABLE billing.customer_credit_notes(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 store_id UUID NOT NULL,
 adjustment_id UUID NOT NULL,
 currency_code CHAR(3) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 remaining_minor BIGINT NOT NULL CHECK(remaining_minor>=0 AND remaining_minor<=amount_minor),
 status VARCHAR(24) NOT NULL CHECK(status IN ('issued','partially_redeemed','redeemed','void')),
 idempotency_key VARCHAR(120) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 reason VARCHAR(500) NOT NULL,
 issued_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(adjustment_id,tenant_id) REFERENCES billing.bill_adjustments(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id)
);
CREATE INDEX customer_credit_notes_customer_idx
 ON billing.customer_credit_notes(tenant_id,customer_id,status,created_at DESC);
CREATE INDEX customer_credit_notes_adjustment_idx
 ON billing.customer_credit_notes(tenant_id,adjustment_id);

CREATE TABLE billing.customer_credit_note_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 credit_note_id UUID NOT NULL,
 event_type VARCHAR(20) NOT NULL CHECK(event_type IN ('issued','redeemed','voided')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 balance_after_minor BIGINT NOT NULL CHECK(balance_after_minor>=0),
 source_type VARCHAR(40) NOT NULL,
 source_id UUID NOT NULL,
 bill_id UUID,
 tender_id UUID,
 created_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(credit_note_id,tenant_id) REFERENCES billing.customer_credit_notes(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(tender_id,tenant_id) REFERENCES billing.tenders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,source_type,source_id,event_type)
);
CREATE INDEX customer_credit_note_events_history_idx
 ON billing.customer_credit_note_events(tenant_id,credit_note_id,occurred_at DESC,id DESC);

CREATE OR REPLACE FUNCTION billing.reject_customer_credit_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'customer_credit_note_events_are_append_only';
END $$;
CREATE TRIGGER customer_credit_note_events_immutable
 BEFORE UPDATE OR DELETE ON billing.customer_credit_note_events
 FOR EACH ROW EXECUTE FUNCTION billing.reject_customer_credit_event_mutation();

ALTER TABLE billing.customer_credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.customer_credit_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_credit_notes_tenant_isolation ON billing.customer_credit_notes
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE billing.customer_credit_note_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.customer_credit_note_events FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_credit_note_events_tenant_isolation ON billing.customer_credit_note_events
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description)
VALUES('billing.customer.credit.manage','Issue and inspect customer credit notes and account balances')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code IN ('tenant-owner','store-manager','store-admin')
 AND p.code='billing.customer.credit.manage'
ON CONFLICT(role_id,permission_id) DO NOTHING;

COMMIT;

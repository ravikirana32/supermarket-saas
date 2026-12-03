BEGIN;
ALTER TABLE procurement.supplier_return_lines ADD COLUMN accepted_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(accepted_quantity>=0);
ALTER TABLE procurement.supplier_return_lines ADD COLUMN rejected_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(rejected_quantity>=0);
ALTER TABLE procurement.supplier_return_lines ADD CONSTRAINT supplier_return_line_receipt_quantity_check CHECK(accepted_quantity+rejected_quantity<=quantity);
ALTER TABLE procurement.supplier_return_lines ADD CONSTRAINT supplier_return_line_receipt_identity_uq UNIQUE(id,return_id,tenant_id);
CREATE TABLE procurement.supplier_return_receipts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,return_id UUID NOT NULL,
 supplier_reference VARCHAR(120) NOT NULL,supplier_received_at TIMESTAMPTZ NOT NULL,
 outcome VARCHAR(20) NOT NULL CHECK(outcome IN ('accepted','partially_accepted','rejected')),
 notes VARCHAR(1000),recorded_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(return_id,tenant_id) REFERENCES procurement.supplier_returns(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,return_id),UNIQUE(tenant_id,idempotency_key),UNIQUE(id,return_id,tenant_id)
);
CREATE TABLE procurement.supplier_return_receipt_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,receipt_id UUID NOT NULL,return_id UUID NOT NULL,
 return_line_id UUID NOT NULL,dispatched_quantity NUMERIC(18,3) NOT NULL CHECK(dispatched_quantity>0),
 accepted_quantity NUMERIC(18,3) NOT NULL CHECK(accepted_quantity>=0),
 rejected_quantity NUMERIC(18,3) NOT NULL CHECK(rejected_quantity>=0),
 discrepancy_reason VARCHAR(500),
 FOREIGN KEY(receipt_id,return_id,tenant_id) REFERENCES procurement.supplier_return_receipts(id,return_id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(return_line_id,return_id,tenant_id) REFERENCES procurement.supplier_return_lines(id,return_id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,receipt_id,return_line_id),
 CHECK(accepted_quantity+rejected_quantity=dispatched_quantity),
 CHECK(rejected_quantity=0 OR length(trim(discrepancy_reason))>0)
);
CREATE INDEX supplier_return_receipt_lines_return_idx ON procurement.supplier_return_receipt_lines(tenant_id,return_id,return_line_id);
ALTER TABLE procurement.supplier_return_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement.supplier_return_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_return_receipts_tenant_isolation ON procurement.supplier_return_receipts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE procurement.supplier_return_receipt_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement.supplier_return_receipt_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_return_receipt_lines_tenant_isolation ON procurement.supplier_return_receipt_lines
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION procurement.reject_supplier_return_receipt_mutation_p320() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'supplier return receipt evidence is immutable'; END; $$;
CREATE TRIGGER supplier_return_receipts_immutable_p320 BEFORE UPDATE OR DELETE ON procurement.supplier_return_receipts
 FOR EACH ROW EXECUTE FUNCTION procurement.reject_supplier_return_receipt_mutation_p320();
CREATE TRIGGER supplier_return_receipt_lines_immutable_p320 BEFORE UPDATE OR DELETE ON procurement.supplier_return_receipt_lines
 FOR EACH ROW EXECUTE FUNCTION procurement.reject_supplier_return_receipt_mutation_p320();
COMMIT;

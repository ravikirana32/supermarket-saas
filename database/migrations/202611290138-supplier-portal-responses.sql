BEGIN;
CREATE TABLE procurement.supplier_portal_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  supplier_id UUID NOT NULL,
  purchase_order_id UUID NOT NULL,
  responded_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  response VARCHAR(12) NOT NULL CHECK (response IN ('accepted','rejected')),
  expected_delivery_date DATE,
  supplier_reference VARCHAR(120),
  comments VARCHAR(1000),
  idempotency_key VARCHAR(120) NOT NULL,
  request_fingerprint CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (purchase_order_id,tenant_id) REFERENCES procurement.purchase_orders(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE (tenant_id,idempotency_key),
  UNIQUE (id,tenant_id)
);
CREATE INDEX supplier_portal_responses_po_idx
  ON procurement.supplier_portal_responses(tenant_id,purchase_order_id,created_at DESC);
ALTER TABLE procurement.supplier_portal_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement.supplier_portal_responses FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_portal_responses_tenant_isolation
  ON procurement.supplier_portal_responses
  USING (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

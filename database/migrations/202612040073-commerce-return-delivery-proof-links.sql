BEGIN;
ALTER TABLE delivery.delivery_proofs ADD CONSTRAINT delivery_proofs_id_delivery_tenant_unique UNIQUE(id,delivery_id,tenant_id);
CREATE TABLE commerce.order_return_delivery_proof_links(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 request_id UUID NOT NULL,
 order_id UUID NOT NULL,
 delivery_id UUID NOT NULL,
 proof_id UUID NOT NULL,
 driver_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 proof_created_at TIMESTAMPTZ NOT NULL,
 linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,request_id),
 FOREIGN KEY(request_id,tenant_id) REFERENCES commerce.order_cancellation_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(delivery_id,tenant_id) REFERENCES delivery.deliveries(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(proof_id,delivery_id,tenant_id) REFERENCES delivery.delivery_proofs(id,delivery_id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX order_return_delivery_proof_order_idx ON commerce.order_return_delivery_proof_links(tenant_id,order_id,proof_created_at DESC);
ALTER TABLE commerce.order_return_delivery_proof_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_return_delivery_proof_links FORCE ROW LEVEL SECURITY;
CREATE POLICY order_return_delivery_proof_links_tenant_policy ON commerce.order_return_delivery_proof_links
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_order_return_delivery_proof_link_mutation() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'ORDER_RETURN_DELIVERY_PROOF_LINK_IMMUTABLE'; END; $$;
CREATE TRIGGER order_return_delivery_proof_links_immutable
 BEFORE UPDATE OR DELETE ON commerce.order_return_delivery_proof_links
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_return_delivery_proof_link_mutation();
-- Backfill all legacy delivery return requests that already have verified recipient proof.
INSERT INTO commerce.order_return_delivery_proof_links
 (tenant_id,request_id,order_id,delivery_id,proof_id,driver_user_id,proof_created_at)
SELECT r.tenant_id,r.id,r.order_id,d.id,p.id,p.driver_user_id,p.created_at
FROM commerce.order_cancellation_requests r
JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id AND o.fulfilment_method='delivery'
JOIN delivery.deliveries d ON d.tenant_id=r.tenant_id AND d.order_id=r.order_id AND d.status='delivered'
JOIN delivery.delivery_proofs p ON p.tenant_id=d.tenant_id AND p.delivery_id=d.id
WHERE r.request_type='return'
 AND NOT EXISTS(SELECT 1 FROM commerce.order_return_delivery_proof_links l WHERE l.tenant_id=r.tenant_id AND l.request_id=r.id)
ON CONFLICT(tenant_id,request_id) DO NOTHING;
COMMIT;
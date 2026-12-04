BEGIN;
-- Enforce that the linked return request and delivery are the same order, not merely the same tenant.
ALTER TABLE commerce.order_cancellation_requests
 ADD CONSTRAINT order_cancellation_requests_id_order_tenant_unique UNIQUE(id,order_id,tenant_id);
ALTER TABLE delivery.deliveries
 ADD CONSTRAINT deliveries_id_order_tenant_unique UNIQUE(id,order_id,tenant_id);
ALTER TABLE delivery.delivery_proofs
 ADD CONSTRAINT delivery_proofs_id_delivery_tenant_driver_created_unique
 UNIQUE(id,delivery_id,tenant_id,driver_user_id,created_at);

ALTER TABLE commerce.order_return_delivery_proof_links
 ADD CONSTRAINT order_return_pod_request_order_fk
 FOREIGN KEY(request_id,order_id,tenant_id)
 REFERENCES commerce.order_cancellation_requests(id,order_id,tenant_id) ON DELETE RESTRICT,
 ADD CONSTRAINT order_return_pod_delivery_order_fk
 FOREIGN KEY(delivery_id,order_id,tenant_id)
 REFERENCES delivery.deliveries(id,order_id,tenant_id) ON DELETE RESTRICT,
 ADD CONSTRAINT order_return_pod_exact_proof_snapshot_fk
 FOREIGN KEY(proof_id,delivery_id,tenant_id,driver_user_id,proof_created_at)
 REFERENCES delivery.delivery_proofs(id,delivery_id,tenant_id,driver_user_id,created_at) ON DELETE RESTRICT;
COMMIT;

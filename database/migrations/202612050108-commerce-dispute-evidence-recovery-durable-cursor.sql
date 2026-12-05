BEGIN;
-- Durable global keyset checkpoint for the bounded dispute-evidence recovery worker.
-- This operational row is accessed by the worker service database role.
CREATE TABLE commerce.commerce_worker_checkpoints (
  worker_key VARCHAR(120) PRIMARY KEY,
  last_tenant_id UUID REFERENCES tenant.tenants(id) ON DELETE SET NULL,
  completed_cycles BIGINT NOT NULL DEFAULT 0 CHECK (completed_cycles >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO commerce.commerce_worker_checkpoints(worker_key,last_tenant_id)
VALUES ('commerce-dispute-evidence-dispatch-recovery',NULL);
COMMENT ON TABLE commerce.commerce_worker_checkpoints IS
 'Durable operational cursors for bounded commerce background workers; restrict access to service database roles.';
COMMIT;

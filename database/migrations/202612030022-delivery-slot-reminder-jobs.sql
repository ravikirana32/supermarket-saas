BEGIN;
CREATE TABLE delivery.delivery_slot_reminder_jobs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,delivery_id UUID NOT NULL,
 reminder_code VARCHAR(16) NOT NULL CHECK(reminder_code IN ('slot_24h','slot_2h')),
 scheduled_for TIMESTAMPTZ NOT NULL,status VARCHAR(12) NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','queued','skipped')),
 outbox_count INTEGER NOT NULL DEFAULT 0 CHECK(outbox_count>=0),
 queued_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(delivery_id,tenant_id) REFERENCES delivery.deliveries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,delivery_id,reminder_code)
);
CREATE INDEX delivery_slot_reminder_due_idx ON delivery.delivery_slot_reminder_jobs(tenant_id,status,scheduled_for);
ALTER TABLE delivery.delivery_slot_reminder_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.delivery_slot_reminder_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY delivery_slot_reminder_jobs_tenant_isolation ON delivery.delivery_slot_reminder_jobs
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

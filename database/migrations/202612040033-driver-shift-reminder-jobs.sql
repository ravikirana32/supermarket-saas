BEGIN;
ALTER TABLE delivery.driver_availability_windows ADD CONSTRAINT driver_availability_windows_id_tenant_unique UNIQUE(id,tenant_id);
CREATE TABLE delivery.driver_shift_reminder_jobs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 availability_window_id UUID NOT NULL,
 reminder_code VARCHAR(16) NOT NULL CHECK(reminder_code IN ('shift_24h','shift_2h')),
 scheduled_for TIMESTAMPTZ NOT NULL,
 status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','queued','skipped')),
 outbox_count INTEGER NOT NULL DEFAULT 0 CHECK(outbox_count>=0),
 queued_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(availability_window_id,tenant_id) REFERENCES delivery.driver_availability_windows(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,availability_window_id,reminder_code),
 UNIQUE(id,tenant_id)
);
CREATE INDEX driver_shift_reminder_due_idx ON delivery.driver_shift_reminder_jobs(tenant_id,scheduled_for,id) WHERE status='pending';
ALTER TABLE delivery.driver_shift_reminder_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.driver_shift_reminder_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_shift_reminder_jobs_tenant_policy ON delivery.driver_shift_reminder_jobs
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

BEGIN;
CREATE TABLE delivery.driver_availability_windows(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 driver_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 starts_at TIMESTAMPTZ NOT NULL,ends_at TIMESTAMPTZ NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'available' CHECK(status IN ('available','unavailable')),
 note VARCHAR(240),created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 CHECK(ends_at>starts_at),CHECK(ends_at<=starts_at+interval '24 hours')
);
CREATE INDEX driver_availability_lookup_idx ON delivery.driver_availability_windows(tenant_id,store_id,driver_user_id,starts_at,ends_at);
ALTER TABLE delivery.driver_availability_windows ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.driver_availability_windows FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_availability_tenant_isolation ON delivery.driver_availability_windows
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
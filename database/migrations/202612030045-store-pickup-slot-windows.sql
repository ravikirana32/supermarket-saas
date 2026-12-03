BEGIN;
CREATE TABLE store.pickup_slot_windows(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 starts_at TIMESTAMPTZ NOT NULL,ends_at TIMESTAMPTZ NOT NULL,capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 50),
 reserved_count INTEGER NOT NULL DEFAULT 0 CHECK(reserved_count BETWEEN 0 AND capacity),
 status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled','closed')),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,UNIQUE(id,tenant_id,store_id),CHECK(ends_at>starts_at));
CREATE INDEX pickup_slot_windows_store_start_idx ON store.pickup_slot_windows(tenant_id,store_id,starts_at) WHERE status='active';
ALTER TABLE store.pickup_slot_windows ENABLE ROW LEVEL SECURITY;ALTER TABLE store.pickup_slot_windows FORCE ROW LEVEL SECURITY;
CREATE POLICY pickup_slot_windows_tenant_isolation ON store.pickup_slot_windows USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

BEGIN;
CREATE TABLE delivery.driver_shift_exceptions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 driver_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 starts_at TIMESTAMPTZ NOT NULL,
 ends_at TIMESTAMPTZ NOT NULL,
 reason VARCHAR(500) NOT NULL CHECK(length(trim(reason))>=5),
 status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled')),
 idempotency_key VARCHAR(160) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 cancelled_at TIMESTAMPTZ,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id,store_id),
 CHECK(ends_at>starts_at),
 CHECK(ends_at<=starts_at+interval '90 days')
);
CREATE INDEX driver_shift_exceptions_overlap_idx ON delivery.driver_shift_exceptions(tenant_id,store_id,driver_user_id,starts_at,ends_at) WHERE status='active';
CREATE TABLE delivery.driver_shift_exception_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 exception_id UUID NOT NULL,
 event_type VARCHAR(12) NOT NULL CHECK(event_type IN ('created','cancelled')),
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reason VARCHAR(500) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(exception_id,tenant_id,store_id) REFERENCES delivery.driver_shift_exceptions(id,tenant_id,store_id) ON DELETE RESTRICT
);
CREATE FUNCTION delivery.reject_driver_shift_exception_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'DRIVER_SHIFT_EXCEPTION_EVENTS_ARE_APPEND_ONLY'; END $$;
CREATE TRIGGER driver_shift_exception_events_append_only BEFORE UPDATE OR DELETE ON delivery.driver_shift_exception_events
 FOR EACH ROW EXECUTE FUNCTION delivery.reject_driver_shift_exception_event_mutation();
ALTER TABLE delivery.driver_shift_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.driver_shift_exceptions FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_shift_exceptions_tenant_policy ON delivery.driver_shift_exceptions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE delivery.driver_shift_exception_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.driver_shift_exception_events FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_shift_exception_events_tenant_policy ON delivery.driver_shift_exception_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

BEGIN;
CREATE SCHEMA IF NOT EXISTS delivery;

CREATE TABLE delivery.store_delivery_profiles(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT false,
 base_fee_minor BIGINT NOT NULL DEFAULT 0 CHECK(base_fee_minor>=0),
 per_km_fee_minor BIGINT NOT NULL DEFAULT 0 CHECK(per_km_fee_minor>=0),
 free_delivery_threshold_minor BIGINT CHECK(free_delivery_threshold_minor IS NULL OR free_delivery_threshold_minor>=0),
 max_delivery_distance_km NUMERIC(7,2) CHECK(max_delivery_distance_km IS NULL OR max_delivery_distance_km BETWEEN 0.1 AND 250),
 slot_booking_required BOOLEAN NOT NULL DEFAULT false,
 slot_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK(slot_duration_minutes BETWEEN 15 AND 240),
 default_slot_capacity INTEGER NOT NULL DEFAULT 10 CHECK(default_slot_capacity BETWEEN 1 AND 1000),
 preparation_minutes INTEGER NOT NULL DEFAULT 30 CHECK(preparation_minutes BETWEEN 0 AND 1440),
 cod_enabled BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,store_id)
);
CREATE TABLE delivery.service_zones(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 name VARCHAR(120) NOT NULL,
 state_code CHAR(2),
 enabled BOOLEAN NOT NULL DEFAULT true,
 city_names TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 postal_codes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 center_latitude NUMERIC(10,7),
 center_longitude NUMERIC(10,7),
 radius_km NUMERIC(7,2),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 CHECK((center_latitude IS NULL AND center_longitude IS NULL AND radius_km IS NULL)
    OR (center_latitude IS NOT NULL AND center_longitude IS NOT NULL AND radius_km IS NOT NULL
        AND center_latitude BETWEEN -90 AND 90 AND center_longitude BETWEEN -180 AND 180
        AND radius_km BETWEEN 0.1 AND 250))
);
CREATE INDEX delivery_zones_store_idx ON delivery.service_zones(tenant_id,store_id,enabled);
CREATE INDEX delivery_zones_postal_gin_idx ON delivery.service_zones USING GIN(postal_codes);
CREATE INDEX delivery_zones_city_gin_idx ON delivery.service_zones USING GIN(city_names);

CREATE TABLE delivery.delivery_slots(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 starts_at TIMESTAMPTZ NOT NULL,
 ends_at TIMESTAMPTZ NOT NULL,
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 1000),
 reserved_count INTEGER NOT NULL DEFAULT 0 CHECK(reserved_count BETWEEN 0 AND capacity),
 status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 CHECK(ends_at>starts_at),
 UNIQUE(tenant_id,store_id,starts_at),
 UNIQUE(id,tenant_id,store_id)
);
CREATE INDEX delivery_slots_available_idx ON delivery.delivery_slots(tenant_id,store_id,status,starts_at)
 WHERE status='open';

CREATE TABLE delivery.deliveries(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 order_id UUID NOT NULL,
 slot_id UUID,
 tracking_code VARCHAR(48) NOT NULL UNIQUE,
 status VARCHAR(20) NOT NULL DEFAULT 'queued'
  CHECK(status IN ('queued','assigned','accepted','picked_up','in_transit','delivered','failed','returned','cancelled')),
 delivery_fee_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_fee_minor>=0),
 distance_km NUMERIC(8,2),
 recipient_name VARCHAR(180) NOT NULL,
 recipient_phone VARCHAR(32) NOT NULL,
 address_snapshot JSONB NOT NULL,
 assigned_driver_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 assigned_at TIMESTAMPTZ,
 delivered_at TIMESTAMPTZ,
 failure_reason VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(slot_id,tenant_id,store_id) REFERENCES delivery.delivery_slots(id,tenant_id,store_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,order_id),
 UNIQUE(id,tenant_id)
);
CREATE INDEX deliveries_store_status_idx ON delivery.deliveries(tenant_id,store_id,status,created_at DESC);
CREATE INDEX deliveries_driver_idx ON delivery.deliveries(tenant_id,assigned_driver_user_id,status);
CREATE INDEX deliveries_tracking_idx ON delivery.deliveries(tracking_code);

CREATE TABLE delivery.delivery_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 delivery_id UUID NOT NULL,
 event_type VARCHAR(40) NOT NULL,
 from_status VARCHAR(20),
 to_status VARCHAR(20),
 note VARCHAR(500),
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(delivery_id,tenant_id) REFERENCES delivery.deliveries(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX delivery_events_timeline_idx ON delivery.delivery_events(tenant_id,delivery_id,occurred_at);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['store_delivery_profiles','service_zones','delivery_slots','deliveries','delivery_events'] LOOP
  EXECUTE format('ALTER TABLE delivery.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE delivery.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON delivery.%I USING (tenant_id=NULLIF(current_setting(%L,true),%L)::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(%L,true),%L)::uuid)',t||'_tenant_isolation',t,'app.tenant_id','','app.tenant_id','');
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION delivery.reject_delivery_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'delivery_events_are_append_only'; END $$;
CREATE TRIGGER delivery_events_no_update_delete BEFORE UPDATE OR DELETE ON delivery.delivery_events
 FOR EACH ROW EXECUTE FUNCTION delivery.reject_delivery_event_mutation();

INSERT INTO identity.permissions(code,description) VALUES
 ('delivery.manage','Manage delivery zones, capacity, assignments and delivery lifecycle')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='commerce.order.manage'
 JOIN identity.permissions p ON p.code='delivery.manage'
 ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

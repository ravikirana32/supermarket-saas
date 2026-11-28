BEGIN;
CREATE TABLE commerce.store_discovery_profiles(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 show_in_marketplace BOOLEAN NOT NULL DEFAULT true,
 accepting_orders BOOLEAN NOT NULL DEFAULT true,
 featured BOOLEAN NOT NULL DEFAULT false,
 category_codes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 service_cities TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 service_postal_codes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 delivery_radius_km NUMERIC(7,2),
 pickup_instructions TEXT,
 delivery_instructions TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,store_id),
 CHECK(delivery_radius_km IS NULL OR delivery_radius_km BETWEEN 0 AND 250)
);
CREATE INDEX storefronts_public_discovery_tenant_idx ON commerce.storefronts(tenant_id,status,slug);
CREATE INDEX store_addresses_discovery_lookup_idx ON store.store_addresses(tenant_id,store_id,address_type,created_at);
CREATE INDEX store_hours_discovery_lookup_idx ON store.store_operating_hours(tenant_id,store_id,weekday);
CREATE INDEX store_discovery_visible_idx ON commerce.store_discovery_profiles(tenant_id,show_in_marketplace,accepting_orders,featured);
CREATE INDEX store_discovery_postal_gin_idx ON commerce.store_discovery_profiles USING GIN(service_postal_codes);
CREATE INDEX store_discovery_city_gin_idx ON commerce.store_discovery_profiles USING GIN(service_cities);
ALTER TABLE commerce.store_discovery_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.store_discovery_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY store_discovery_profiles_tenant_isolation ON commerce.store_discovery_profiles
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('storefront.discovery.manage','Manage public marketplace discovery profile for a store')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='storefront.manage'
 JOIN identity.permissions p ON p.code='storefront.discovery.manage'
 ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

BEGIN;
CREATE SCHEMA IF NOT EXISTS commerce;
CREATE TABLE commerce.storefronts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 slug VARCHAR(80) NOT NULL,
 display_name VARCHAR(180) NOT NULL,
 tagline VARCHAR(240),
 description TEXT,
 logo_object_key VARCHAR(500),
 primary_color VARCHAR(7) NOT NULL DEFAULT '#14532d' CHECK(primary_color ~ '^#[0-9A-Fa-f]{6}$'),
 accent_color VARCHAR(7) NOT NULL DEFAULT '#f59e0b' CHECK(accent_color ~ '^#[0-9A-Fa-f]{6}$'),
 currency_code CHAR(3) NOT NULL DEFAULT 'INR',
 locale VARCHAR(12) NOT NULL DEFAULT 'en-IN',
 support_email VARCHAR(320),
 support_phone VARCHAR(32),
 delivery_enabled BOOLEAN NOT NULL DEFAULT false,
 pickup_enabled BOOLEAN NOT NULL DEFAULT true,
 minimum_order_minor BIGINT NOT NULL DEFAULT 0 CHECK(minimum_order_minor>=0),
 status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','suspended')),
 seo_title VARCHAR(180),
 seo_description VARCHAR(320),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,slug),
 UNIQUE(store_id),
 UNIQUE(id,tenant_id)
);
CREATE INDEX storefronts_public_lookup_idx ON commerce.storefronts(slug,status) WHERE status='published';

ALTER TABLE commerce.storefronts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.storefronts FORCE ROW LEVEL SECURITY;
CREATE POLICY storefronts_tenant_isolation ON commerce.storefronts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description) VALUES
 ('storefront.manage','Manage store ecommerce storefront settings'),
 ('storefront.publish','Publish or suspend a store storefront')
ON CONFLICT(code) DO NOTHING;
COMMIT;

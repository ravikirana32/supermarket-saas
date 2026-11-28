BEGIN;
CREATE SCHEMA IF NOT EXISTS store;

-- Ensure referenced tenant/organization pairs are unique for tenant-safe FKs.
CREATE UNIQUE INDEX IF NOT EXISTS organizations_id_tenant_uq
  ON organization.organizations(id, tenant_id);

CREATE TABLE store.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(180) NOT NULL,
  store_type VARCHAR(32) NOT NULL CHECK (store_type IN ('supermarket','convenience','dark_store','warehouse','distribution_center')),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','suspended','closed')),
  timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  locale VARCHAR(12) NOT NULL DEFAULT 'en-IN',
  gstin VARCHAR(15),
  email VARCHAR(320),
  phone VARCHAR(32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stores_org_tenant_fk FOREIGN KEY (organization_id, tenant_id)
    REFERENCES organization.organizations(id, tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id, code),
  UNIQUE(id, tenant_id)
);
CREATE INDEX stores_org_status_idx ON store.stores(tenant_id, organization_id, status);

CREATE TABLE store.store_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL,
  address_type VARCHAR(16) NOT NULL CHECK (address_type IN ('billing','shipping','registered')),
  line1 VARCHAR(180) NOT NULL,
  line2 VARCHAR(180),
  locality VARCHAR(120),
  city VARCHAR(100) NOT NULL,
  district VARCHAR(100),
  state_code CHAR(2) NOT NULL,
  postal_code VARCHAR(12) NOT NULL,
  country_code CHAR(2) NOT NULL DEFAULT 'IN',
  latitude NUMERIC(10,7),
  longitude NUMERIC(10,7),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, tenant_id) REFERENCES store.stores(id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE store.store_operating_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL,
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  is_closed BOOLEAN NOT NULL DEFAULT false,
  opens_at TIME,
  closes_at TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, tenant_id) REFERENCES store.stores(id, tenant_id) ON DELETE CASCADE,
  UNIQUE(store_id, weekday),
  CHECK ((is_closed = true AND opens_at IS NULL AND closes_at IS NULL)
      OR (is_closed = false AND opens_at IS NOT NULL AND closes_at IS NOT NULL AND opens_at <> closes_at))
);

CREATE TABLE store.store_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, tenant_id) REFERENCES store.stores(id, tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, user_id) REFERENCES tenant.tenant_memberships(tenant_id, user_id) ON DELETE CASCADE,
  UNIQUE(store_id, user_id)
);

CREATE TABLE store.store_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL,
  user_id UUID NOT NULL,
  role_id UUID NOT NULL REFERENCES identity.roles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, tenant_id) REFERENCES store.stores(id, tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (store_id, user_id) REFERENCES store.store_memberships(store_id, user_id) ON DELETE CASCADE,
  UNIQUE(store_id, user_id, role_id)
);

CREATE TABLE store.warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  organization_id UUID NOT NULL,
  store_id UUID,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(180) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, tenant_id) REFERENCES organization.organizations(id, tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (store_id, tenant_id) REFERENCES store.stores(id, tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id, code)
);

-- Enable and force RLS on every tenant-owned store table.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stores','store_addresses','store_operating_hours','store_memberships','store_roles','warehouses']
  LOOP
    EXECUTE format('ALTER TABLE store.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE store.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON store.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      t || '_tenant_isolation', t
    );
  END LOOP;
END $$;

COMMIT;

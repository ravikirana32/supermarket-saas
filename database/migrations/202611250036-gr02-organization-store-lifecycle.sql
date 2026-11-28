BEGIN;

ALTER TABLE organization.organizations
  ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','inactive','archived')),
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE organization.organization_members
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('invited','active','suspended'));
UPDATE organization.organization_members om
   SET tenant_id=o.tenant_id
  FROM organization.organizations o
 WHERE o.id=om.organization_id AND om.tenant_id IS NULL;
ALTER TABLE organization.organization_members
  ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE organization.organization_members
  ADD CONSTRAINT organization_members_tenant_fk
    FOREIGN KEY (organization_id,tenant_id)
    REFERENCES organization.organizations(id,tenant_id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS organization_members_tenant_status_idx
  ON organization.organization_members(tenant_id,organization_id,status);
ALTER TABLE organization.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization.organization_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS organization_members_tenant_isolation ON organization.organization_members;
CREATE POLICY organization_members_tenant_isolation ON organization.organization_members
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description) VALUES
 ('organization.manage','Create, update, archive organizations and manage organization members'),
 ('store.manage','Manage store profile, addresses, operating hours and lifecycle'),
 ('catalogue.category.manage','Manage product categories and category lifecycle'),
 ('catalogue.brand.manage','Manage brands and brand lifecycle')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code='tenant-owner' AND p.code IN ('organization.manage','store.manage','catalogue.category.manage','catalogue.brand.manage')
ON CONFLICT DO NOTHING;

COMMIT;

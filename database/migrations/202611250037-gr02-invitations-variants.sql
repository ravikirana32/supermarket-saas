BEGIN;
CREATE TABLE organization.organization_invitations (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 organization_id UUID NOT NULL,
 email VARCHAR(320) NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE,
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked','expired')),
 invited_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 accepted_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 accepted_at TIMESTAMPTZ,
 revoked_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,tenant_id) REFERENCES organization.organizations(id,tenant_id) ON DELETE CASCADE
);
CREATE INDEX organization_invitations_tenant_status_idx ON organization.organization_invitations(tenant_id,status,expires_at);
CREATE UNIQUE INDEX organization_invitations_pending_email_uq ON organization.organization_invitations(tenant_id,organization_id,lower(email)) WHERE status='pending';
ALTER TABLE organization.organization_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization.organization_invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_invitations_tenant_isolation ON organization.organization_invitations
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid OR token_hash=NULLIF(current_setting('app.invitation_token_hash',true),''))
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

CREATE TABLE catalogue.product_variant_barcodes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 variant_id UUID NOT NULL,
 barcode VARCHAR(80) NOT NULL,
 barcode_type VARCHAR(16) NOT NULL DEFAULT 'other' CHECK(barcode_type IN ('ean8','ean13','upc_a','upc_e','code128','qr','other')),
 is_primary BOOLEAN NOT NULL DEFAULT false,
 status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,barcode)
);
INSERT INTO catalogue.product_variant_barcodes(tenant_id,variant_id,barcode,barcode_type,is_primary)
SELECT tenant_id,id,barcode,'other',true FROM catalogue.product_variants WHERE barcode IS NOT NULL
ON CONFLICT(tenant_id,barcode) DO NOTHING;
CREATE INDEX product_variant_barcodes_variant_idx ON catalogue.product_variant_barcodes(tenant_id,variant_id,status);
CREATE UNIQUE INDEX product_variant_barcodes_primary_uq ON catalogue.product_variant_barcodes(tenant_id,variant_id) WHERE is_primary AND status='active';
ALTER TABLE catalogue.product_variant_barcodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalogue.product_variant_barcodes FORCE ROW LEVEL SECURITY;
CREATE POLICY product_variant_barcodes_tenant_isolation ON catalogue.product_variant_barcodes
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description) VALUES
 ('organization.invite.manage','Create, revoke and accept organization invitations'),
 ('catalogue.variant.manage','Create, update and archive product variants and barcodes')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code='tenant-owner' AND p.code IN ('organization.invite.manage','catalogue.variant.manage')
ON CONFLICT DO NOTHING;
COMMIT;

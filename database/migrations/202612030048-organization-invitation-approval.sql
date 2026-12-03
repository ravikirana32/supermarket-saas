BEGIN;
ALTER TABLE organization.organizations ADD COLUMN invitation_approval_required BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE organization.organization_invitations
 ADD COLUMN approval_required BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN approval_status VARCHAR(16) NOT NULL DEFAULT 'not_required' CHECK(approval_status IN ('not_required','pending','approved','rejected')),
 ADD COLUMN approved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 ADD COLUMN approved_at TIMESTAMPTZ;
CREATE INDEX organization_invitations_approval_queue_idx ON organization.organization_invitations(tenant_id,organization_id,created_at) WHERE status='pending' AND approval_status='pending';
INSERT INTO identity.permissions(code,description) VALUES('organization.invite.approve','Approve or reject organization invitations subject to organization policy') ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id) SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p WHERE r.code='tenant-owner' AND p.code='organization.invite.approve' ON CONFLICT DO NOTHING;
COMMIT;

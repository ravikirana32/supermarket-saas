BEGIN;
DELETE FROM identity.role_permissions WHERE permission_id IN (SELECT id FROM identity.permissions WHERE code='organization.invite.approve');
DELETE FROM identity.permissions WHERE code='organization.invite.approve';
DROP INDEX IF EXISTS organization.organization_invitations_approval_queue_idx;
ALTER TABLE organization.organization_invitations DROP COLUMN IF EXISTS approved_at,DROP COLUMN IF EXISTS approved_by,DROP COLUMN IF EXISTS approval_status,DROP COLUMN IF EXISTS approval_required;
ALTER TABLE organization.organizations DROP COLUMN IF EXISTS invitation_approval_required;
COMMIT;

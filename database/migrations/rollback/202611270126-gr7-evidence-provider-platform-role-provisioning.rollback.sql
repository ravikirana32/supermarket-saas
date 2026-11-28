BEGIN;
DELETE FROM identity.role_permissions
WHERE permission_id IN (
 SELECT id FROM identity.permissions WHERE code IN (
  'platform.evidence_provider.governance.read',
  'platform.evidence_provider.governance.manage',
  'platform.evidence_provider.governance.approve',
  'platform.evidence_provider.governance.revoke'
 )
)
AND role_id IN (SELECT id FROM identity.roles WHERE code IN ('platform_security','platform_operations'));
DELETE FROM identity.permissions WHERE code IN (
 'platform.evidence_provider.governance.read',
 'platform.evidence_provider.governance.manage',
 'platform.evidence_provider.governance.approve',
 'platform.evidence_provider.governance.revoke'
) AND NOT EXISTS (SELECT 1 FROM identity.role_permissions rp WHERE rp.permission_id=identity.permissions.id);
-- Role rows are retained intentionally: other platform grants or assignments may use them.
COMMIT;

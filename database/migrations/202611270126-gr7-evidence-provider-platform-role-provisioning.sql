BEGIN;
INSERT INTO identity.roles(code,name) VALUES
 ('platform_security','Platform Security'),
 ('platform_operations','Platform Operations')
ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name;
INSERT INTO identity.permissions(code,description) VALUES
 ('platform.evidence_provider.governance.read','Read evidence provider governance and audit history'),
 ('platform.evidence_provider.governance.manage','Submit provider dossier and record sandbox certification'),
 ('platform.evidence_provider.governance.approve','Approve or reject provider production governance'),
 ('platform.evidence_provider.governance.revoke','Revoke evidence provider production governance')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code IN ('platform_security','platform_operations')
  AND p.code IN ('platform.evidence_provider.governance.read',
    'platform.evidence_provider.governance.manage',
    'platform.evidence_provider.governance.approve',
    'platform.evidence_provider.governance.revoke')
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

BEGIN;
INSERT INTO identity.permissions(code,description) VALUES ('platform.commerce.dispute_recovery.incidents.manage','Acknowledge and resolve commerce dispute evidence recovery incidents.')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code IN ('platform_operations','platform_security') AND p.code='platform.commerce.dispute_recovery.incidents.manage'
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

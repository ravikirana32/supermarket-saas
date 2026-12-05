BEGIN;
INSERT INTO identity.roles(code,name) VALUES ('platform_operations','Platform Operations'),('platform_security','Platform Security')
ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name;
INSERT INTO identity.permissions(code,description) VALUES ('platform.commerce.dispute_recovery.incidents.read','Read commerce dispute evidence recovery incidents and operational summaries.')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code IN ('platform_operations','platform_security') AND p.code='platform.commerce.dispute_recovery.incidents.read'
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

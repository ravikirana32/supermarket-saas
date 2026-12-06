BEGIN;
INSERT INTO identity.permissions(code,description) VALUES ('platform.delivery.carriers.manage','Run controlled, audited carrier shipment reconciliation across tenants.') ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id) SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p WHERE r.code IN ('platform_operations','platform_security') AND p.code='platform.delivery.carriers.manage' ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

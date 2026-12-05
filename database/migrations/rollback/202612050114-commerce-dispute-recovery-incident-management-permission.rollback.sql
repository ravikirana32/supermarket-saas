BEGIN;
DELETE FROM identity.role_permissions rp USING identity.permissions p WHERE rp.permission_id=p.id AND p.code='platform.commerce.dispute_recovery.incidents.manage';
DELETE FROM identity.permissions WHERE code='platform.commerce.dispute_recovery.incidents.manage';
COMMIT;

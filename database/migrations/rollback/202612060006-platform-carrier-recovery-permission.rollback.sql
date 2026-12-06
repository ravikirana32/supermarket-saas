BEGIN;
DELETE FROM identity.role_permissions rp USING identity.permissions p WHERE rp.permission_id=p.id AND p.code='platform.delivery.carriers.manage';
DELETE FROM identity.permissions WHERE code='platform.delivery.carriers.manage';
COMMIT;

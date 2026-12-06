BEGIN;
DROP TRIGGER IF EXISTS marketplace_delivery_manual_release_events_no_mutation ON platform.marketplace_delivery_manual_release_events;
DROP FUNCTION IF EXISTS platform.reject_marketplace_delivery_manual_release_event_mutation();
DROP TABLE IF EXISTS platform.marketplace_delivery_manual_release_events;
DROP TABLE IF EXISTS platform.marketplace_delivery_manual_release_requests;
DELETE FROM identity.role_permissions rp USING identity.permissions p WHERE rp.permission_id=p.id AND p.code IN ('platform.marketplace.delivery.release.request','platform.marketplace.delivery.release.approve');
DELETE FROM identity.permissions WHERE code IN ('platform.marketplace.delivery.release.request','platform.marketplace.delivery.release.approve');
COMMIT;

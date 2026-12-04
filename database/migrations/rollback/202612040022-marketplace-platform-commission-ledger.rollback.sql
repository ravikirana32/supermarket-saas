BEGIN;
DROP TRIGGER IF EXISTS platform_commission_events_append_only ON marketplace.platform_commission_events;
DROP FUNCTION IF EXISTS marketplace.reject_platform_commission_event_mutation_p403();
DROP TABLE IF EXISTS marketplace.platform_commission_events;
DROP TABLE IF EXISTS marketplace.platform_commission_entries;
COMMIT;

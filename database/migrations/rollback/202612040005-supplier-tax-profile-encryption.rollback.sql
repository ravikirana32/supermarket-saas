BEGIN;
DROP TRIGGER IF EXISTS supplier_tax_profile_events_no_update_delete ON procurement.supplier_tax_profile_events;
DROP FUNCTION IF EXISTS procurement.reject_supplier_tax_profile_event_mutation();
DROP TABLE IF EXISTS procurement.supplier_tax_profile_events;
DROP TABLE IF EXISTS procurement.supplier_tax_profiles;
COMMIT;

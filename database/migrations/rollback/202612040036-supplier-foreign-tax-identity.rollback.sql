BEGIN;
DROP TABLE IF EXISTS procurement.supplier_foreign_tax_profile_events;
DROP FUNCTION IF EXISTS procurement.reject_supplier_foreign_tax_profile_event_mutation_p436();
DROP TABLE IF EXISTS procurement.supplier_foreign_tax_profiles;
COMMIT;

BEGIN;
DROP TABLE IF EXISTS commerce.customer_retention_runs;
DROP TABLE IF EXISTS commerce.customer_retention_policies;
DROP TABLE IF EXISTS commerce.customer_privacy_holds;
DROP TRIGGER IF EXISTS customer_privacy_request_events_append_only ON commerce.customer_privacy_request_events;
DROP FUNCTION IF EXISTS commerce.reject_customer_privacy_event_mutation();
DROP TABLE IF EXISTS commerce.customer_privacy_request_events;
ALTER TABLE commerce.customer_privacy_requests DROP CONSTRAINT IF EXISTS customer_privacy_requests_id_tenant_uq,
 DROP COLUMN IF EXISTS result_fingerprint,DROP COLUMN IF EXISTS result_summary,DROP COLUMN IF EXISTS decision_by,
 DROP COLUMN IF EXISTS decision_at,DROP COLUMN IF EXISTS outcome_note;
DROP INDEX IF EXISTS commerce.customer_privacy_requests_status_idx;
DELETE FROM identity.role_permissions WHERE permission_id=(SELECT id FROM identity.permissions WHERE code='commerce.customer.privacy.manage');
DELETE FROM identity.permissions WHERE code='commerce.customer.privacy.manage';
COMMIT;
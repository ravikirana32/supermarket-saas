BEGIN;
DELETE FROM identity.role_permissions WHERE permission_id IN (
 SELECT id FROM identity.permissions WHERE code IN ('platform.subscriptions.billing.read','platform.subscriptions.billing.manage'));
DELETE FROM identity.permissions WHERE code IN ('platform.subscriptions.billing.read','platform.subscriptions.billing.manage');
DROP TRIGGER IF EXISTS subscription_billing_event_immutable ON platform.subscription_billing_events;
DROP FUNCTION IF EXISTS platform.reject_subscription_billing_event_mutation();
DROP TABLE IF EXISTS platform.subscription_billing_events;
DROP INDEX IF EXISTS platform.subscription_invoice_dunning_idx;
DROP INDEX IF EXISTS platform.subscription_renewal_due_idx;
DROP TABLE IF EXISTS platform.subscription_billing_preferences;
COMMIT;

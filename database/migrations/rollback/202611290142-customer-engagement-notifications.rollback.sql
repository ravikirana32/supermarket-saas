-- Security-policy repair is intentionally forward-safe: preserve forced tenant RLS.
BEGIN;
ALTER TABLE commerce.customer_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_preferences FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS customer_preferences_tenant_isolation ON commerce.customer_preferences;
CREATE POLICY customer_preferences_tenant_isolation ON commerce.customer_preferences
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.customer_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_consents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS customer_consents_tenant_isolation ON commerce.customer_consents;
CREATE POLICY customer_consents_tenant_isolation ON commerce.customer_consents
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.customer_privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_privacy_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS customer_privacy_requests_tenant_isolation ON commerce.customer_privacy_requests;
CREATE POLICY customer_privacy_requests_tenant_isolation ON commerce.customer_privacy_requests
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

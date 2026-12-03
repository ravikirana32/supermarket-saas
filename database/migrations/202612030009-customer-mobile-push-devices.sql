BEGIN;
CREATE TABLE IF NOT EXISTS commerce.customer_push_devices (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,customer_id UUID NOT NULL,
 user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,device_id UUID NOT NULL,
 expo_push_token VARCHAR(256) NOT NULL,platform VARCHAR(10) NOT NULL CHECK(platform IN ('ios','android')),
 last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),revoked_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT customer_push_devices_customer_fk FOREIGN KEY(tenant_id,customer_id) REFERENCES commerce.customers(tenant_id,id) ON DELETE CASCADE,
 CONSTRAINT customer_push_devices_device_uq UNIQUE(tenant_id,device_id),
 CONSTRAINT customer_push_devices_token_uq UNIQUE(tenant_id,expo_push_token)
);
CREATE INDEX IF NOT EXISTS customer_push_devices_active_user_idx ON commerce.customer_push_devices(tenant_id,user_id,last_seen_at DESC) WHERE revoked_at IS NULL;
ALTER TABLE commerce.customer_push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_push_devices FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_push_devices_tenant_isolation ON commerce.customer_push_devices
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

BEGIN;

ALTER TABLE identity.notification_delivery_attempts
  DROP CONSTRAINT IF EXISTS notification_delivery_attempts_event_type_check;
ALTER TABLE identity.notification_delivery_attempts
  ADD CONSTRAINT notification_delivery_attempts_event_type_check
  CHECK (event_type IN ('claimed','sent','failed','dead_letter','lease_recovered','fallback_queued','fallback_cancelled'));

CREATE TABLE IF NOT EXISTS identity.customer_notification_contact_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('email','sms')),
  destination VARCHAR(320) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (customer_id, tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS customer_notification_contact_challenges_lookup_idx
  ON identity.customer_notification_contact_challenges(tenant_id,user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS customer_notification_contact_challenges_expiry_idx
  ON identity.customer_notification_contact_challenges(expires_at) WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS commerce.customer_verified_notification_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  customer_id UUID NOT NULL,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('email','sms')),
  destination VARCHAR(320) NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL,
  fallback_opted_in_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE CASCADE,
  UNIQUE(id,tenant_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS customer_verified_notification_contacts_active_uq
  ON commerce.customer_verified_notification_contacts(tenant_id,customer_id,channel)
  WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS customer_verified_notification_contacts_fallback_idx
  ON commerce.customer_verified_notification_contacts(tenant_id,customer_id,channel)
  WHERE revoked_at IS NULL AND fallback_opted_in_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS identity.notification_fallback_policies (
  tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  email_to_sms BOOLEAN NOT NULL DEFAULT false,
  sms_to_email BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT enabled OR email_to_sms OR sms_to_email)
);

CREATE TABLE IF NOT EXISTS commerce.customer_notification_contact_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  customer_id UUID NOT NULL,
  contact_id UUID,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  event_type VARCHAR(24) NOT NULL CHECK (event_type IN ('verified_opted_in','revoked','replaced')),
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('email','sms')),
  destination_fingerprint CHAR(64) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (contact_id,tenant_id) REFERENCES commerce.customer_verified_notification_contacts(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS customer_notification_contact_events_history_idx
  ON commerce.customer_notification_contact_events(tenant_id,customer_id,occurred_at DESC);

CREATE OR REPLACE FUNCTION commerce.reject_customer_notification_contact_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'customer notification contact events are append-only'; END;
$$;
DROP TRIGGER IF EXISTS customer_notification_contact_events_immutable ON commerce.customer_notification_contact_events;
CREATE TRIGGER customer_notification_contact_events_immutable
BEFORE UPDATE OR DELETE ON commerce.customer_notification_contact_events
FOR EACH ROW EXECUTE FUNCTION commerce.reject_customer_notification_contact_event_mutation();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['customer_notification_contact_challenges','notification_fallback_policies'] LOOP
    EXECUTE format('ALTER TABLE identity.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE identity.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON identity.%I',t||'_tenant_policy',t);
    EXECUTE format('CREATE POLICY %I ON identity.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_policy',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['customer_verified_notification_contacts','customer_notification_contact_events'] LOOP
    EXECUTE format('ALTER TABLE commerce.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE commerce.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON commerce.%I',t||'_tenant_policy',t);
    EXECUTE format('CREATE POLICY %I ON commerce.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_policy',t);
  END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('commerce.customer.notification_contact.manage','Verify and manage own notification fallback contacts'),
 ('platform.notifications.fallback.read','Read tenant notification fallback policy'),
 ('platform.notifications.fallback.manage','Manage tenant notification fallback policy')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code='customer' AND p.code='commerce.customer.notification_contact.manage'
ON CONFLICT(role_id,permission_id) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT rp.role_id,pnew.id FROM identity.role_permissions rp
JOIN identity.permissions pmanage ON pmanage.id=rp.permission_id AND pmanage.code='platform.roles.manage'
CROSS JOIN identity.permissions pnew WHERE pnew.code='platform.notifications.fallback.manage'
ON CONFLICT(role_id,permission_id) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT rp.role_id,pnew.id FROM identity.role_permissions rp
JOIN identity.permissions pread ON pread.id=rp.permission_id AND pread.code='platform.notifications.delivery.read'
CROSS JOIN identity.permissions pnew WHERE pnew.code='platform.notifications.fallback.read'
ON CONFLICT(role_id,permission_id) DO NOTHING;

COMMENT ON TABLE commerce.customer_verified_notification_contacts IS
  'Alternate transactional notification destinations; only verified contacts with explicit fallback opt-in may be used by notification fallback.';
COMMENT ON COLUMN commerce.customer_verified_notification_contacts.fallback_opted_in_at IS
  'Explicit customer opt-in timestamp for transactional notification channel fallback.';

COMMIT;

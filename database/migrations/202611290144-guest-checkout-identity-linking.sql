BEGIN;
ALTER TABLE identity.users ADD COLUMN password_setup_required BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE commerce.guest_checkout_challenges(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 store_id UUID NOT NULL,
 contact_channel VARCHAR(20) NOT NULL CHECK(contact_channel IN ('email','sms')),
 destination VARCHAR(320) NOT NULL,
 destination_fingerprint CHAR(64) NOT NULL,
 display_name VARCHAR(180) NOT NULL,
 code_hash CHAR(64) NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 expires_at TIMESTAMPTZ NOT NULL,
 consumed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE
);
CREATE INDEX guest_checkout_challenges_rate_idx
 ON commerce.guest_checkout_challenges(tenant_id,store_id,destination_fingerprint,created_at DESC);
CREATE INDEX guest_checkout_challenges_expiry_idx
 ON commerce.guest_checkout_challenges(expires_at) WHERE consumed_at IS NULL;

CREATE TABLE commerce.guest_checkout_sessions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 store_id UUID NOT NULL,
 user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
 customer_id UUID NOT NULL,
 cart_id UUID,
 created_account BOOLEAN NOT NULL DEFAULT false,
 token_hash CHAR(64) NOT NULL UNIQUE,
 expires_at TIMESTAMPTZ NOT NULL,
 revoked_at TIMESTAMPTZ,
 last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(cart_id,tenant_id) REFERENCES commerce.carts(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX guest_checkout_sessions_lookup_idx
 ON commerce.guest_checkout_sessions(tenant_id,store_id,expires_at)
 WHERE revoked_at IS NULL;

ALTER TABLE commerce.customer_verified_notification_contacts
 ALTER COLUMN fallback_opted_in_at DROP NOT NULL;
ALTER TABLE commerce.customer_notification_contact_events
 DROP CONSTRAINT IF EXISTS customer_notification_contact_events_event_type_check;
ALTER TABLE commerce.customer_notification_contact_events
 ADD CONSTRAINT customer_notification_contact_events_event_type_check
 CHECK(event_type IN ('verified','verified_opted_in','revoked','replaced'));

ALTER TABLE commerce.guest_checkout_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.guest_checkout_challenges FORCE ROW LEVEL SECURITY;
CREATE POLICY guest_checkout_challenges_tenant_policy ON commerce.guest_checkout_challenges
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.guest_checkout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.guest_checkout_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY guest_checkout_sessions_tenant_policy ON commerce.guest_checkout_sessions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

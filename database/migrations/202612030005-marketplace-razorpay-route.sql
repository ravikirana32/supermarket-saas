BEGIN;
CREATE TABLE marketplace.razorpay_route_accounts(
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 store_id UUID NOT NULL,
 linked_account_id VARCHAR(80) NOT NULL,
 commission_bps INTEGER NOT NULL DEFAULT 0 CHECK(commission_bps BETWEEN 0 AND 10000),
 enabled BOOLEAN NOT NULL DEFAULT false,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,store_id),
 UNIQUE(linked_account_id),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE
);
CREATE TABLE marketplace.parent_payment_attempts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,
 provider_order_id VARCHAR(120),provider_payment_id VARCHAR(120),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),currency_code CHAR(3) NOT NULL CHECK(currency_code='INR'),
 status VARCHAR(24) NOT NULL CHECK(status IN ('creating','created','outcome_unknown','captured','failed')),
 allocation_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,provider_response JSONB NOT NULL DEFAULT '{}'::jsonb,
 failure_code VARCHAR(100),captured_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(parent_order_id),UNIQUE(user_id,idempotency_key),UNIQUE(provider_order_id),UNIQUE(provider_payment_id)
);
CREATE TABLE marketplace.parent_payment_transfers(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 parent_child_id UUID NOT NULL,razorpay_account_id VARCHAR(80) NOT NULL,amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 commission_minor BIGINT NOT NULL DEFAULT 0 CHECK(commission_minor>=0),transfer_id VARCHAR(120),
 reversed_minor BIGINT NOT NULL DEFAULT 0 CHECK(reversed_minor>=0 AND reversed_minor<=amount_minor),
 status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','created','processed','failed','partially_reversed','reversed','attention_required')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_child_id) REFERENCES marketplace.parent_order_children(id) ON DELETE RESTRICT,
 UNIQUE(attempt_id,parent_child_id),UNIQUE(transfer_id)
);
CREATE TABLE marketplace.parent_payment_refunds(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_order_id UUID NOT NULL,user_id UUID NOT NULL,refund_case_id UUID NOT NULL,
 provider_payment_id VARCHAR(120) NOT NULL,provider_refund_id VARCHAR(120),amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 status VARCHAR(24) NOT NULL CHECK(status IN ('reversal_pending','refund_pending','confirmed','failed','attention_required')),
 failure_code VARCHAR(100),provider_response JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(refund_case_id) REFERENCES marketplace.parent_order_refund_cases(id) ON DELETE RESTRICT,
 UNIQUE(refund_case_id),UNIQUE(provider_refund_id)
);
CREATE TABLE marketplace.razorpay_webhook_events(
 event_id VARCHAR(180) PRIMARY KEY,user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(100) NOT NULL,payload_hash CHAR(64) NOT NULL,received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Minimal provider-to-parent lookup supports webhook payloads that omit order notes.
-- This table contains only internal identifiers and is not exposed through application APIs.
CREATE TABLE marketplace.razorpay_webhook_lookup(
 provider_order_id VARCHAR(120) PRIMARY KEY,
 provider_payment_id VARCHAR(120) UNIQUE,
 parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT
);
CREATE INDEX marketplace_parent_payment_status_idx ON marketplace.parent_payment_attempts(status,created_at);
CREATE INDEX marketplace_parent_transfer_child_idx ON marketplace.parent_payment_transfers(parent_order_id,parent_child_id);
ALTER TABLE marketplace.razorpay_route_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.razorpay_route_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_route_account_tenant_isolation ON marketplace.razorpay_route_accounts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE marketplace.parent_payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_parent_payment_user_isolation ON marketplace.parent_payment_attempts
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_payment_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_transfers FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_parent_transfer_user_isolation ON marketplace.parent_payment_transfers
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_parent_refund_payment_user_isolation ON marketplace.parent_payment_refunds
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.razorpay_webhook_events FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_razorpay_webhook_user_isolation ON marketplace.razorpay_webhook_events
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('platform.marketplace.route.read','Read marketplace Razorpay Route linked-account configuration and payment operations.'),
 ('platform.marketplace.route.manage','Manage marketplace Razorpay Route linked-account configuration and parent refunds.')
ON CONFLICT(code) DO NOTHING;
COMMIT;

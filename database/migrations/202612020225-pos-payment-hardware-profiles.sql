BEGIN;
CREATE TABLE pos.payment_attempts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 store_id UUID NOT NULL,
 terminal_id UUID NOT NULL,
 bill_id UUID NOT NULL,
 tender_id UUID NOT NULL,
 provider_code VARCHAR(40) NOT NULL CHECK(provider_code IN ('razorpay')),
 idempotency_key VARCHAR(120) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL DEFAULT 'INR' CHECK(currency_code='INR'),
 status VARCHAR(16) NOT NULL DEFAULT 'created' CHECK(status IN ('created','authorized','captured','failed','expired')),
 provider_order_id VARCHAR(120),
 provider_payment_id VARCHAR(120),
 failure_code VARCHAR(80),
 provider_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(terminal_id,tenant_id) REFERENCES pos.terminals(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(tender_id,tenant_id) REFERENCES billing.tenders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,store_id,idempotency_key),
 UNIQUE(tenant_id,provider_code,provider_order_id),
 UNIQUE(tenant_id,provider_code,provider_payment_id)
);
CREATE INDEX pos_payment_attempt_bill_idx ON pos.payment_attempts(tenant_id,store_id,bill_id,created_at DESC);
CREATE TABLE pos.hardware_profiles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 store_id UUID NOT NULL,
 profile_code VARCHAR(60) NOT NULL,
 display_name VARCHAR(120) NOT NULL,
 device_type VARCHAR(20) NOT NULL CHECK(device_type IN ('receipt_printer','barcode_scanner','cash_drawer','weighing_scale','payment_terminal')),
 config JSONB NOT NULL DEFAULT '{}'::jsonb,
 enabled BOOLEAN NOT NULL DEFAULT true,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,store_id,profile_code)
);
ALTER TABLE pos.payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos.payment_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY pos_payment_attempt_tenant_policy ON pos.payment_attempts
 USING (tenant_id = nullif(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE pos.hardware_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos.hardware_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY pos_hardware_profile_tenant_policy ON pos.hardware_profiles
 USING (tenant_id = nullif(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

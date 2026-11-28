BEGIN;
CREATE TABLE IF NOT EXISTS cash.shift_denomination_counts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, shift_id uuid NOT NULL,
 denomination_minor bigint NOT NULL CHECK (denomination_minor > 0), unit_count integer NOT NULL CHECK (unit_count >= 0),
 line_total_minor bigint NOT NULL CHECK (line_total_minor = denomination_minor * unit_count), counted_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id),
 UNIQUE (tenant_id,shift_id,denomination_minor)
);
CREATE TABLE IF NOT EXISTS cash.drawer_handovers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, drawer_id uuid NOT NULL,
 from_shift_id uuid NOT NULL, to_shift_id uuid NOT NULL, from_cashier_user_id uuid NOT NULL,
 to_cashier_user_id uuid NOT NULL, amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
 currency_code char(3) NOT NULL, reason text NOT NULL CHECK (length(trim(reason)) >= 5), idempotency_key varchar(120) NOT NULL, request_fingerprint char(64) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (from_shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id),
 FOREIGN KEY (to_shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id), CHECK(from_shift_id<>to_shift_id), UNIQUE(tenant_id,idempotency_key)
);
CREATE TABLE IF NOT EXISTS cash.bank_deposits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, store_id uuid NOT NULL,
 shift_id uuid NOT NULL, deposit_reference varchar(120) NOT NULL, amount_minor bigint NOT NULL CHECK(amount_minor>0),
 currency_code char(3) NOT NULL, status varchar(20) NOT NULL DEFAULT 'recorded' CHECK(status IN ('recorded','matched','rejected')),
 bank_reference varchar(120), matched_at timestamptz, matched_by uuid, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id), UNIQUE(tenant_id,deposit_reference)
);
CREATE INDEX IF NOT EXISTS ix_cash_deposits_shift ON cash.bank_deposits(tenant_id,shift_id,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS ux_cash_deposits_bank_reference ON cash.bank_deposits(tenant_id,bank_reference) WHERE bank_reference IS NOT NULL;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['shift_denomination_counts','drawer_handovers','bank_deposits'] LOOP
  EXECUTE format('ALTER TABLE cash.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE cash.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON cash.%I',t);
  EXECUTE format('CREATE POLICY tenant_isolation ON cash.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true),'''')::uuid)',t);
 END LOOP;
END $$;
COMMIT;

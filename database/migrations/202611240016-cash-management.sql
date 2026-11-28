BEGIN;
CREATE SCHEMA IF NOT EXISTS cash;
CREATE TABLE cash.drawers(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 code VARCHAR(60) NOT NULL,name VARCHAR(120) NOT NULL,status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,store_id,code),UNIQUE(id,tenant_id)
);
CREATE TABLE cash.shifts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,drawer_id UUID NOT NULL,
 terminal_id UUID NOT NULL,cashier_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 currency_code CHAR(3) NOT NULL,opening_float_minor BIGINT NOT NULL CHECK(opening_float_minor>=0),
 opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),closed_at TIMESTAMPTZ,
 expected_cash_minor BIGINT,counted_cash_minor BIGINT,variance_minor BIGINT,
 closing_note TEXT,closed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 supervisor_approval_id UUID,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(drawer_id,tenant_id) REFERENCES cash.drawers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(terminal_id,tenant_id) REFERENCES pos.terminals(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id),
 CHECK((status='open' AND closed_at IS NULL AND counted_cash_minor IS NULL) OR
       (status='closed' AND closed_at IS NOT NULL AND counted_cash_minor IS NOT NULL AND expected_cash_minor IS NOT NULL AND variance_minor=counted_cash_minor-expected_cash_minor))
);
CREATE UNIQUE INDEX cash_one_open_shift_per_drawer ON cash.shifts(tenant_id,drawer_id) WHERE status='open';
CREATE UNIQUE INDEX cash_one_open_shift_per_terminal ON cash.shifts(tenant_id,terminal_id) WHERE status='open';
CREATE TABLE cash.movements(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,shift_id UUID NOT NULL,
 movement_type VARCHAR(16) NOT NULL CHECK(movement_type IN ('opening_float','cash_in','cash_out','safe_drop','cash_refund','correction')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),signed_amount_minor BIGINT NOT NULL,
 reason_code VARCHAR(40) NOT NULL,reason TEXT NOT NULL CHECK(length(trim(reason))>=3),
 idempotency_key VARCHAR(120) NOT NULL,reference_type VARCHAR(24),reference_id UUID,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 CHECK((movement_type IN ('opening_float','cash_in') AND signed_amount_minor=amount_minor) OR
       (movement_type IN ('cash_out','safe_drop','cash_refund') AND signed_amount_minor=-amount_minor) OR
       movement_type='correction')
);
CREATE TABLE cash.closure_approvals(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,shift_id UUID NOT NULL,
 requested_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 approved_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 variance_minor BIGINT NOT NULL,reason TEXT NOT NULL CHECK(length(trim(reason))>=5),
 approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id)
);
ALTER TABLE cash.shifts ADD CONSTRAINT cash_shift_approval_fk
 FOREIGN KEY(supervisor_approval_id,tenant_id) REFERENCES cash.closure_approvals(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE billing.tenders ADD COLUMN cash_shift_id UUID;
ALTER TABLE billing.tenders ADD CONSTRAINT billing_tender_cash_shift_fk
 FOREIGN KEY(cash_shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE billing.refund_intents ADD COLUMN cash_shift_id UUID;
ALTER TABLE billing.refund_intents ADD COLUMN failure_reason TEXT;
ALTER TABLE billing.refund_intents ADD COLUMN failed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL;
ALTER TABLE billing.refund_intents ADD COLUMN failed_at TIMESTAMPTZ;
ALTER TABLE billing.refund_intents ADD CONSTRAINT billing_refund_cash_shift_fk
 FOREIGN KEY(cash_shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id) ON DELETE RESTRICT;
CREATE INDEX cash_shift_tender_idx ON billing.tenders(tenant_id,cash_shift_id,status) WHERE method='cash';
CREATE INDEX cash_shift_refund_idx ON billing.refund_intents(tenant_id,cash_shift_id,status) WHERE method='cash';
CREATE OR REPLACE FUNCTION cash.reject_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'cash_ledger_is_append_only'; END $$;
CREATE TRIGGER cash_movements_append_only BEFORE UPDATE OR DELETE ON cash.movements
FOR EACH ROW EXECUTE FUNCTION cash.reject_ledger_mutation();

CREATE OR REPLACE FUNCTION cash.guard_shift_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='closed' THEN RAISE EXCEPTION 'closed_cash_shift_is_immutable'; END IF;
 IF NEW.tenant_id<>OLD.tenant_id OR NEW.store_id<>OLD.store_id OR NEW.drawer_id<>OLD.drawer_id OR
    NEW.terminal_id<>OLD.terminal_id OR NEW.cashier_user_id<>OLD.cashier_user_id OR
    NEW.currency_code<>OLD.currency_code OR NEW.opening_float_minor<>OLD.opening_float_minor OR
    NEW.opened_at<>OLD.opened_at THEN RAISE EXCEPTION 'cash_shift_identity_is_immutable'; END IF;
 IF NEW.status NOT IN ('open','closed') THEN RAISE EXCEPTION 'invalid_cash_shift_status'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cash_shift_update_guard BEFORE UPDATE ON cash.shifts
FOR EACH ROW EXECUTE FUNCTION cash.guard_shift_update();
CREATE OR REPLACE FUNCTION cash.guard_movement_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM cash.shifts s WHERE s.id=NEW.shift_id AND s.tenant_id=NEW.tenant_id AND s.status='open') THEN
  RAISE EXCEPTION 'cash_movement_requires_open_shift';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cash_movement_open_shift_guard BEFORE INSERT ON cash.movements
FOR EACH ROW EXECUTE FUNCTION cash.guard_movement_insert();
CREATE TRIGGER cash_closure_approvals_append_only BEFORE UPDATE OR DELETE ON cash.closure_approvals
FOR EACH ROW EXECUTE FUNCTION cash.reject_ledger_mutation();

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['drawers','shifts','movements','closure_approvals'] LOOP
  EXECUTE format('ALTER TABLE cash.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE cash.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON cash.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('cash.drawer.manage','Create and manage cash drawers'),
 ('cash.shift.open','Open cashier shifts and assign drawers'),
 ('cash.movement.create','Record cash-in, cash-out and safe drops'),
 ('cash.shift.close','Count and close cashier shifts'),
 ('cash.variance.approve','Approve cash variance at shift closure'),
 ('cash.shift.read','Read cash shift and reconciliation reports')
ON CONFLICT(code) DO NOTHING;
COMMIT;

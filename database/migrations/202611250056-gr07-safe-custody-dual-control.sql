BEGIN;
CREATE TABLE cash.safe_custody_drops (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, shift_id uuid NOT NULL,
 movement_id uuid NOT NULL UNIQUE, amount_minor bigint NOT NULL CHECK(amount_minor>0), currency_code char(3) NOT NULL,
 dropped_by uuid NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reason text NOT NULL CHECK(length(trim(reason))>=3), idempotency_key varchar(120) NOT NULL,
 request_fingerprint char(64) NOT NULL, status varchar(12) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
 received_amount_minor bigint, received_by uuid REFERENCES identity.users(id) ON DELETE RESTRICT,
 resolution_note text, resolved_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(movement_id) REFERENCES cash.movements(id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,idempotency_key),
 CHECK((status='pending' AND received_by IS NULL AND resolved_at IS NULL AND received_amount_minor IS NULL) OR
       (status IN ('accepted','rejected') AND received_by IS NOT NULL AND resolved_at IS NOT NULL AND received_amount_minor IS NOT NULL)),
 CHECK(status<>'accepted' OR received_amount_minor=amount_minor),
 CHECK(received_by IS NULL OR received_by<>dropped_by)
);
CREATE INDEX ix_safe_custody_pending ON cash.safe_custody_drops(tenant_id,created_at) WHERE status='pending';
CREATE TABLE cash.safe_custody_drop_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, drop_id uuid NOT NULL,
 event_type varchar(12) NOT NULL CHECK(event_type IN ('accepted','rejected')),
 actor_user_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 amount_minor bigint NOT NULL CHECK(amount_minor>=0), note text NOT NULL CHECK(length(trim(note))>=5),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(drop_id,tenant_id) REFERENCES cash.safe_custody_drops(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,drop_id)
);
CREATE OR REPLACE FUNCTION cash.reject_safe_custody_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'cash_safe_custody_events_are_immutable'; END $$;
CREATE TRIGGER safe_custody_event_append_only BEFORE UPDATE OR DELETE ON cash.safe_custody_drop_events
FOR EACH ROW EXECUTE FUNCTION cash.reject_safe_custody_event_mutation();
ALTER TABLE cash.safe_custody_drops ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash.safe_custody_drops FORCE ROW LEVEL SECURITY;
CREATE POLICY safe_custody_drops_tenant_isolation ON cash.safe_custody_drops
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE cash.safe_custody_drop_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash.safe_custody_drop_events FORCE ROW LEVEL SECURITY;
CREATE POLICY safe_custody_events_tenant_isolation ON cash.safe_custody_drop_events
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMENT ON TABLE cash.safe_custody_drops IS 'Dual-control safe custody intake linked to the source drawer safe-drop movement.';
COMMENT ON TABLE cash.safe_custody_drop_events IS 'Append-only acceptance or rejection evidence for safe custody drops.';
COMMIT;

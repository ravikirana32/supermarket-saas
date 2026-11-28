BEGIN;
CREATE TABLE cash.shift_closure_evidence (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 shift_id UUID NOT NULL,
 closed_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 blind_close BOOLEAN NOT NULL DEFAULT false,
 counted_cash_minor BIGINT NOT NULL CHECK(counted_cash_minor>=0),
 expected_cash_minor BIGINT NOT NULL CHECK(expected_cash_minor>=0),
 variance_minor BIGINT NOT NULL,
 denomination_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(denomination_snapshot)='array'),
 denomination_total_minor BIGINT NOT NULL DEFAULT 0 CHECK(denomination_total_minor>=0),
 closing_note TEXT,
 supervisor_approval_id UUID,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(shift_id,tenant_id) REFERENCES cash.shifts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supervisor_approval_id,tenant_id) REFERENCES cash.closure_approvals(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,shift_id),
 CHECK(variance_minor=counted_cash_minor-expected_cash_minor),
 CHECK((blind_close=false) OR (jsonb_array_length(denomination_snapshot)>0 AND denomination_total_minor=counted_cash_minor))
);
CREATE OR REPLACE FUNCTION cash.reject_shift_closure_evidence_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'cash_shift_closure_evidence_is_immutable'; END $$;
CREATE TRIGGER cash_shift_closure_evidence_append_only BEFORE UPDATE OR DELETE ON cash.shift_closure_evidence
FOR EACH ROW EXECUTE FUNCTION cash.reject_shift_closure_evidence_mutation();
ALTER TABLE cash.shift_closure_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash.shift_closure_evidence FORCE ROW LEVEL SECURITY;
CREATE POLICY shift_closure_evidence_tenant_isolation ON cash.shift_closure_evidence
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMENT ON TABLE cash.shift_closure_evidence IS 'Immutable blind or standard cash closure evidence, including the denomination snapshot used at close.';
COMMIT;

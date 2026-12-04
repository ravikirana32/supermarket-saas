BEGIN;
CREATE TABLE cash.movement_gl_matches(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,movement_id UUID NOT NULL,journal_entry_id UUID NOT NULL,
 matched_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reason VARCHAR(500) NOT NULL CHECK(length(trim(reason))>=5),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(movement_id,tenant_id) REFERENCES cash.movements(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,movement_id),UNIQUE(tenant_id,journal_entry_id),UNIQUE(id,tenant_id)
);
CREATE INDEX cash_movement_gl_matches_journal_idx ON cash.movement_gl_matches(tenant_id,journal_entry_id);
CREATE FUNCTION cash.reject_movement_gl_match_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'CASH_MOVEMENT_GL_MATCHES_ARE_APPEND_ONLY'; END $$;
CREATE TRIGGER cash_movement_gl_matches_append_only BEFORE UPDATE OR DELETE ON cash.movement_gl_matches
 FOR EACH ROW EXECUTE FUNCTION cash.reject_movement_gl_match_mutation();
ALTER TABLE cash.movement_gl_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash.movement_gl_matches FORCE ROW LEVEL SECURITY;
CREATE POLICY cash_movement_gl_matches_tenant_policy ON cash.movement_gl_matches
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

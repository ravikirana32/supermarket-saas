BEGIN;
CREATE TABLE finance.supplier_tds_rules(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,section_code VARCHAR(20) NOT NULL,
 description VARCHAR(240) NOT NULL,rate_basis_points INTEGER NOT NULL CHECK(rate_basis_points BETWEEN 1 AND 10000),
 threshold_minor BIGINT NOT NULL DEFAULT 0 CHECK(threshold_minor>=0),effective_from DATE NOT NULL,effective_to DATE,
 liability_account_id UUID NOT NULL,enabled BOOLEAN NOT NULL DEFAULT true,created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),FOREIGN KEY(liability_account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 CHECK(effective_to IS NULL OR effective_to>=effective_from),CHECK(length(trim(description))>=3));
CREATE INDEX supplier_tds_rules_lookup_idx ON finance.supplier_tds_rules(tenant_id,section_code,effective_from,effective_to) WHERE enabled=true;
CREATE TABLE finance.supplier_tds_rule_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,rule_id UUID NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('created','disabled')),details JSONB NOT NULL CHECK(jsonb_typeof(details)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(rule_id,tenant_id) REFERENCES finance.supplier_tds_rules(id,tenant_id) ON DELETE RESTRICT);
CREATE INDEX supplier_tds_rule_events_idx ON finance.supplier_tds_rule_events(tenant_id,rule_id,created_at DESC);
ALTER TABLE finance.supplier_tds_rules ENABLE ROW LEVEL SECURITY;ALTER TABLE finance.supplier_tds_rules FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_rules_tenant_isolation ON finance.supplier_tds_rules USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_tds_rule_events ENABLE ROW LEVEL SECURITY;ALTER TABLE finance.supplier_tds_rule_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_rule_events_tenant_isolation ON finance.supplier_tds_rule_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION finance.reject_supplier_tds_rule_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'supplier_tds_rule_events_are_append_only'; END $$;
CREATE TRIGGER supplier_tds_rule_events_no_update_delete BEFORE UPDATE OR DELETE ON finance.supplier_tds_rule_events FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_tds_rule_event_mutation();
COMMIT;

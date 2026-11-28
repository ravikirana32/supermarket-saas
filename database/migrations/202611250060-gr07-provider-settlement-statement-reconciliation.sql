BEGIN;
CREATE TABLE billing.provider_settlement_batches (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL, statement_reference VARCHAR(160) NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL, request_fingerprint CHAR(64) NOT NULL,
 entry_count INTEGER NOT NULL CHECK(entry_count BETWEEN 1 AND 10000),
 result_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
 imported_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ,
 UNIQUE(tenant_id,idempotency_key), UNIQUE(tenant_id,provider_code,statement_reference), UNIQUE(id,tenant_id)
);
CREATE TABLE billing.provider_settlement_entries (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, batch_id UUID NOT NULL,
 line_number INTEGER NOT NULL CHECK(line_number>0), provider_reference VARCHAR(160) NOT NULL,
 direction VARCHAR(8) NOT NULL CHECK(direction IN ('credit','debit')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0), currency_code CHAR(3) NOT NULL,
 occurred_at TIMESTAMPTZ, description VARCHAR(500),
 match_status VARCHAR(24) NOT NULL CHECK(match_status IN ('matched','amount_mismatch','currency_mismatch','unmatched','ambiguous')),
 owner_type VARCHAR(16) CHECK(owner_type IN ('payment','refund')), owner_id UUID,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(batch_id,tenant_id) REFERENCES billing.provider_settlement_batches(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(batch_id,line_number),
 CHECK((match_status IN ('matched','amount_mismatch','currency_mismatch') AND owner_type IS NOT NULL AND owner_id IS NOT NULL)
    OR (match_status IN ('unmatched','ambiguous') AND owner_type IS NULL AND owner_id IS NULL))
);
CREATE INDEX provider_settlement_entries_review_idx ON billing.provider_settlement_entries(tenant_id,batch_id,match_status);
CREATE OR REPLACE FUNCTION billing.reject_provider_settlement_entry_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'provider_settlement_statement_evidence_is_append_only'; END $$;
CREATE TRIGGER provider_settlement_entries_append_only BEFORE UPDATE OR DELETE ON billing.provider_settlement_entries
FOR EACH ROW EXECUTE FUNCTION billing.reject_provider_settlement_entry_mutation();
CREATE OR REPLACE FUNCTION billing.protect_provider_settlement_batch_identity() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.tenant_id<>OLD.tenant_id OR NEW.provider_code<>OLD.provider_code OR NEW.statement_reference<>OLD.statement_reference
 OR NEW.idempotency_key<>OLD.idempotency_key OR NEW.request_fingerprint<>OLD.request_fingerprint OR NEW.entry_count<>OLD.entry_count
 THEN RAISE EXCEPTION 'provider_settlement_batch_identity_is_immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER provider_settlement_batch_identity_immutable BEFORE UPDATE ON billing.provider_settlement_batches
FOR EACH ROW EXECUTE FUNCTION billing.protect_provider_settlement_batch_identity();
ALTER TABLE billing.provider_settlement_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.provider_settlement_batches FORCE ROW LEVEL SECURITY;
ALTER TABLE billing.provider_settlement_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.provider_settlement_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY provider_settlement_batches_tenant ON billing.provider_settlement_batches
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE POLICY provider_settlement_entries_tenant ON billing.provider_settlement_entries
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.provider.settlement.import','Import and reconcile provider settlement statements')
ON CONFLICT(code) DO NOTHING;
COMMIT;

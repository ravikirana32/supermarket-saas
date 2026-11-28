BEGIN;

-- A provider payout is gross successful captures less confirmed refunds and provider charges.
ALTER TABLE finance.settlement_batches ADD COLUMN refund_minor BIGINT NOT NULL DEFAULT 0 CHECK(refund_minor>=0);
ALTER TABLE finance.settlement_batches DROP CONSTRAINT IF EXISTS settlement_batches_net_minor_check;
ALTER TABLE finance.settlement_batches ADD CONSTRAINT settlement_batches_net_minor_check
 CHECK(net_minor=gross_minor-refund_minor-fee_minor-fee_tax_minor AND net_minor>=0);
ALTER TABLE finance.settlement_items DROP CONSTRAINT IF EXISTS settlement_items_source_type_check;
ALTER TABLE finance.settlement_items ADD CONSTRAINT settlement_items_source_type_check
 CHECK(source_type IN ('pos_tender','commerce_payment','pos_refund'));

CREATE OR REPLACE FUNCTION finance.guard_settlement_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE allocated_gross NUMERIC; allocated_refunds NUMERIC;
BEGIN
 IF OLD.status<>'draft' OR NEW.status<>'reconciled' OR OLD.journal_entry_id IS NOT NULL
  OR (to_jsonb(NEW)-ARRAY['status','journal_entry_id']) IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['status','journal_entry_id']) THEN
  RAISE EXCEPTION 'reconciled_settlement_is_immutable';
 END IF;
 SELECT COALESCE(SUM(gross_minor) FILTER(WHERE source_type IN ('pos_tender','commerce_payment')),0),
        COALESCE(SUM(gross_minor) FILTER(WHERE source_type='pos_refund'),0)
 INTO allocated_gross,allocated_refunds
 FROM finance.settlement_items WHERE tenant_id=NEW.tenant_id AND batch_id=NEW.id;
 IF allocated_gross<>NEW.gross_minor OR allocated_refunds<>NEW.refund_minor
  OR NEW.net_minor<>NEW.gross_minor-NEW.refund_minor-NEW.fee_minor-NEW.fee_tax_minor
  OR NEW.journal_entry_id IS NULL OR NOT EXISTS(
   SELECT 1 FROM finance.journal_entries WHERE id=NEW.journal_entry_id
    AND tenant_id=NEW.tenant_id AND status='posted') THEN
  RAISE EXCEPTION 'settlement_allocations_or_journal_do_not_match_statement';
 END IF;
 RETURN NEW;
END $$;

ALTER TABLE billing.provider_settlement_batches
 ADD COLUMN reconciliation_status VARCHAR(16) NOT NULL DEFAULT 'pending'
   CHECK(reconciliation_status IN ('pending','reconciled')),
 ADD COLUMN settlement_date DATE,
 ADD COLUMN bank_account_code VARCHAR(24),
 ADD COLUMN bank_deposit_reference VARCHAR(160),
 ADD COLUMN reported_net_payout_minor BIGINT CHECK(reported_net_payout_minor>=0),
 ADD COLUMN bank_deposit_amount_minor BIGINT CHECK(bank_deposit_amount_minor>=0),
 ADD COLUMN calculated_net_payout_minor BIGINT CHECK(calculated_net_payout_minor>=0),
 ADD COLUMN fee_minor BIGINT CHECK(fee_minor>=0),
 ADD COLUMN fee_tax_minor BIGINT CHECK(fee_tax_minor>=0),
 ADD COLUMN finance_settlement_batch_id UUID,
 ADD COLUMN reconciled_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 ADD COLUMN reconciled_at TIMESTAMPTZ;
ALTER TABLE billing.provider_settlement_batches ADD CONSTRAINT provider_settlement_finance_batch_fk
 FOREIGN KEY(finance_settlement_batch_id,tenant_id) REFERENCES finance.settlement_batches(id,tenant_id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX provider_statement_bank_deposit_uq
 ON billing.provider_settlement_batches(tenant_id,bank_account_code,bank_deposit_reference)
 WHERE bank_deposit_reference IS NOT NULL;
CREATE UNIQUE INDEX provider_statement_finance_batch_uq
 ON billing.provider_settlement_batches(tenant_id,finance_settlement_batch_id)
 WHERE finance_settlement_batch_id IS NOT NULL;

-- Controlled allocation review for unmatched/ambiguous statement references. Original lines stay immutable.
ALTER TABLE billing.provider_settlement_entries ADD CONSTRAINT provider_settlement_entry_batch_tenant_uq
 UNIQUE(id,batch_id,tenant_id);
CREATE TABLE billing.provider_settlement_entry_resolutions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, batch_id UUID NOT NULL, entry_id UUID NOT NULL,
 owner_type VARCHAR(16) NOT NULL CHECK(owner_type IN ('payment','refund')), owner_id UUID NOT NULL,
 decision_note VARCHAR(500) NOT NULL CHECK(length(btrim(decision_note))>=8), evidence_reference VARCHAR(160) NOT NULL CHECK(length(btrim(evidence_reference))>=3),
 resolved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(batch_id,tenant_id) REFERENCES billing.provider_settlement_batches(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(entry_id,batch_id,tenant_id) REFERENCES billing.provider_settlement_entries(id,batch_id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,entry_id)
);
CREATE OR REPLACE FUNCTION billing.guard_provider_settlement_resolution_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE line RECORD; source RECORD;
BEGIN
 SELECT e.direction,e.amount_minor,e.currency_code,e.match_status,b.provider_code,b.reconciliation_status
 INTO line FROM billing.provider_settlement_entries e JOIN billing.provider_settlement_batches b
  ON b.id=e.batch_id AND b.tenant_id=e.tenant_id
 WHERE e.id=NEW.entry_id AND e.batch_id=NEW.batch_id AND e.tenant_id=NEW.tenant_id;
 IF NOT FOUND OR line.reconciliation_status<>'pending' OR line.match_status NOT IN ('unmatched','ambiguous')
  OR (line.direction='credit' AND NEW.owner_type<>'payment') OR (line.direction='debit' AND NEW.owner_type<>'refund') THEN
  RAISE EXCEPTION 'provider_statement_line_not_resolvable';
 END IF;
 IF NEW.owner_type='payment' THEN
  SELECT provider_code,amount_minor,currency_code,status,method INTO source FROM billing.tenders
   WHERE id=NEW.owner_id AND tenant_id=NEW.tenant_id;
  IF NOT FOUND OR source.status<>'confirmed' OR source.method='cash' THEN RAISE EXCEPTION 'confirmed_provider_tender_required'; END IF;
 ELSE
  SELECT provider_code,amount_minor,currency_code,status INTO source FROM billing.refund_intents
   WHERE id=NEW.owner_id AND tenant_id=NEW.tenant_id;
  IF NOT FOUND OR source.status<>'confirmed' THEN RAISE EXCEPTION 'confirmed_provider_refund_required'; END IF;
 END IF;
 IF source.provider_code IS DISTINCT FROM line.provider_code OR source.amount_minor IS DISTINCT FROM line.amount_minor
  OR upper(btrim(source.currency_code)) IS DISTINCT FROM upper(btrim(line.currency_code)) THEN
  RAISE EXCEPTION 'provider_statement_resolution_source_mismatch';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER provider_settlement_resolution_insert_guard BEFORE INSERT ON billing.provider_settlement_entry_resolutions
 FOR EACH ROW EXECUTE FUNCTION billing.guard_provider_settlement_resolution_insert();
CREATE OR REPLACE FUNCTION billing.reject_provider_settlement_resolution_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'provider_settlement_resolution_is_append_only'; END $$;
CREATE TRIGGER provider_settlement_resolution_append_only BEFORE UPDATE OR DELETE ON billing.provider_settlement_entry_resolutions
 FOR EACH ROW EXECUTE FUNCTION billing.reject_provider_settlement_resolution_mutation();
ALTER TABLE billing.provider_settlement_entry_resolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.provider_settlement_entry_resolutions FORCE ROW LEVEL SECURITY;
CREATE POLICY provider_settlement_entry_resolutions_tenant ON billing.provider_settlement_entry_resolutions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

CREATE OR REPLACE FUNCTION billing.guard_provider_settlement_batch_reconciliation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN
 IF OLD.reconciliation_status='reconciled' THEN
  RAISE EXCEPTION 'provider_settlement_reconciliation_is_immutable';
 END IF;
 IF NEW.tenant_id<>OLD.tenant_id OR NEW.provider_code<>OLD.provider_code
  OR NEW.statement_reference<>OLD.statement_reference OR NEW.idempotency_key<>OLD.idempotency_key
  OR NEW.request_fingerprint<>OLD.request_fingerprint OR NEW.entry_count<>OLD.entry_count THEN
  RAISE EXCEPTION 'provider_settlement_batch_identity_is_immutable';
 END IF;
 IF NEW.reconciliation_status='reconciled' AND EXISTS(SELECT 1 FROM billing.provider_settlement_entries e
   WHERE e.tenant_id=NEW.tenant_id AND e.batch_id=NEW.id AND e.match_status<>'matched'
    AND NOT EXISTS(SELECT 1 FROM billing.provider_settlement_entry_resolutions r WHERE r.tenant_id=e.tenant_id AND r.entry_id=e.id)) THEN
  RAISE EXCEPTION 'provider_statement_contains_unresolved_lines';
 END IF;
 IF NEW.reconciliation_status='reconciled' AND (
  NEW.finance_settlement_batch_id IS NULL OR NEW.bank_account_code IS NULL
  OR NEW.bank_deposit_reference IS NULL OR NEW.settlement_date IS NULL
  OR NEW.reported_net_payout_minor IS NULL OR NEW.calculated_net_payout_minor IS NULL
  OR NEW.reported_net_payout_minor<>NEW.calculated_net_payout_minor OR NEW.bank_deposit_amount_minor IS NULL
  OR NEW.bank_deposit_amount_minor<>NEW.calculated_net_payout_minor OR NEW.fee_minor IS NULL
  OR NEW.fee_tax_minor IS NULL OR NEW.reconciled_at IS NULL
 ) THEN RAISE EXCEPTION 'provider_settlement_reconciliation_evidence_incomplete'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS provider_settlement_batch_identity_immutable ON billing.provider_settlement_batches;
CREATE TRIGGER provider_settlement_batch_identity_immutable BEFORE UPDATE ON billing.provider_settlement_batches
 FOR EACH ROW EXECUTE FUNCTION billing.guard_provider_settlement_batch_reconciliation();

INSERT INTO identity.permissions(code,description) VALUES
 ('billing.provider.settlement.reconcile','Reconcile provider statements to finance and bank payout evidence'),
 ('billing.provider.settlement.resolve','Resolve unmatched provider statement allocations with evidence')
ON CONFLICT(code) DO NOTHING;
COMMIT;

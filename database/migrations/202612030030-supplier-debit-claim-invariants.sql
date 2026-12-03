BEGIN;
ALTER TABLE finance.supplier_debit_note_claims
 ADD CONSTRAINT supplier_debit_claim_settlement_state_ck CHECK(
  (status IN ('issued','acknowledged','rejected') AND settled_minor=0)
  OR (status='partially_settled' AND settled_minor>0 AND settled_minor<total_minor)
  OR (status='settled' AND settled_minor=total_minor)
 );
CREATE OR REPLACE FUNCTION finance.guard_supplier_debit_claim_transition_p338() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'supplier debit note claims cannot be deleted'; END IF;
 IF NEW.tenant_id<>OLD.tenant_id OR NEW.supplier_invoice_id<>OLD.supplier_invoice_id OR
    NEW.supplier_return_id<>OLD.supplier_return_id OR NEW.claim_number<>OLD.claim_number OR
    NEW.claim_date<>OLD.claim_date OR NEW.currency_code<>OLD.currency_code OR NEW.total_minor<>OLD.total_minor OR
    NEW.reason<>OLD.reason OR NEW.idempotency_key<>OLD.idempotency_key OR NEW.request_fingerprint<>OLD.request_fingerprint OR
    NEW.created_by<>OLD.created_by THEN
  RAISE EXCEPTION 'supplier debit note claim identity is immutable';
 END IF;
 IF NOT (
   (OLD.status='issued' AND NEW.status IN ('acknowledged','rejected')) OR
   (OLD.status='acknowledged' AND NEW.status IN ('partially_settled','settled')) OR
   (OLD.status='partially_settled' AND NEW.status IN ('partially_settled','settled'))
  ) THEN RAISE EXCEPTION 'supplier debit note claim transition is invalid'; END IF;
 IF NEW.settled_minor<OLD.settled_minor OR NEW.settled_minor>NEW.total_minor THEN
  RAISE EXCEPTION 'supplier debit note claim settlement amount is invalid';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER supplier_debit_claim_transition_guard_p338
 BEFORE UPDATE OR DELETE ON finance.supplier_debit_note_claims
 FOR EACH ROW EXECUTE FUNCTION finance.guard_supplier_debit_claim_transition_p338();
CREATE OR REPLACE FUNCTION finance.guard_supplier_debit_claim_settlement_p338() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE claim_total BIGINT; claim_settled BIGINT;
BEGIN
 SELECT total_minor,settled_minor INTO claim_total,claim_settled
 FROM finance.supplier_debit_note_claims
 WHERE tenant_id=NEW.tenant_id AND id=NEW.claim_id FOR UPDATE;
 IF claim_total IS NULL OR NEW.settled_minor<=0 OR claim_settled+NEW.settled_minor>claim_total THEN
  RAISE EXCEPTION 'supplier debit note claim settlement exceeds outstanding claim';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER supplier_debit_claim_settlement_guard_p338
 BEFORE INSERT ON finance.supplier_debit_note_claim_settlements
 FOR EACH ROW EXECUTE FUNCTION finance.guard_supplier_debit_claim_settlement_p338();
CREATE OR REPLACE FUNCTION finance.reject_supplier_debit_claim_settlement_mutation_p338() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'supplier debit note claim settlements are immutable'; END; $$;
CREATE TRIGGER supplier_debit_claim_settlements_immutable_p338
 BEFORE UPDATE OR DELETE ON finance.supplier_debit_note_claim_settlements
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_debit_claim_settlement_mutation_p338();
COMMIT;

BEGIN;
ALTER TABLE commerce.order_dispute_evidence_submissions
 ADD COLUMN request_snapshot JSONB,
 ADD COLUMN request_snapshot_sha256 CHAR(64),
 ADD CONSTRAINT order_dispute_evidence_request_snapshot_shape_ck CHECK (
  (request_snapshot IS NULL AND request_snapshot_sha256 IS NULL) OR
  (request_snapshot IS NOT NULL AND jsonb_typeof(request_snapshot)='object'
   AND request_snapshot_sha256 ~ '^[0-9a-f]{64}$'
   AND octet_length(request_snapshot::text)<=262144)
 );
CREATE FUNCTION commerce.guard_order_dispute_evidence_request_snapshot_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.request_snapshot IS DISTINCT FROM NEW.request_snapshot
    OR OLD.request_snapshot_sha256 IS DISTINCT FROM NEW.request_snapshot_sha256
    OR OLD.idempotency_key IS DISTINCT FROM NEW.idempotency_key
    OR OLD.request_fingerprint IS DISTINCT FROM NEW.request_fingerprint THEN
  RAISE EXCEPTION 'ORDER_DISPUTE_EVIDENCE_REQUEST_IDENTITY_IMMUTABLE';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER order_dispute_evidence_request_snapshot_immutable
 BEFORE UPDATE OF request_snapshot,request_snapshot_sha256,idempotency_key,request_fingerprint
 ON commerce.order_dispute_evidence_submissions
 FOR EACH ROW EXECUTE FUNCTION commerce.guard_order_dispute_evidence_request_snapshot_immutable();
COMMIT;

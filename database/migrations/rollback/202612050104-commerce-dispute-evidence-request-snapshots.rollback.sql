BEGIN;
DROP TRIGGER IF EXISTS order_dispute_evidence_request_snapshot_immutable ON commerce.order_dispute_evidence_submissions;
DROP FUNCTION IF EXISTS commerce.guard_order_dispute_evidence_request_snapshot_immutable();
ALTER TABLE commerce.order_dispute_evidence_submissions
 DROP CONSTRAINT IF EXISTS order_dispute_evidence_request_snapshot_shape_ck,
 DROP COLUMN IF EXISTS request_snapshot_sha256,
 DROP COLUMN IF EXISTS request_snapshot;
COMMIT;

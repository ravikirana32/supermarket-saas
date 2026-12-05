BEGIN;
-- Detect abandoned provider dispatches; recovery never resends without an adapter-level idempotency guarantee.
CREATE INDEX order_dispute_evidence_dispatch_recovery_idx
 ON commerce.order_dispute_evidence_submissions(tenant_id,updated_at,id)
 WHERE status='dispatching';
COMMIT;

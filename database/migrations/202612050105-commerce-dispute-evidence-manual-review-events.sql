BEGIN;
CREATE TABLE commerce.order_dispute_evidence_manual_reviews(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 submission_id UUID NOT NULL,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 action VARCHAR(32) NOT NULL CHECK(action IN ('provider_contacted','awaiting_provider','evidence_corrected','escalated')),
 note VARCHAR(500) NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX order_dispute_evidence_manual_reviews_history_idx
 ON commerce.order_dispute_evidence_manual_reviews(tenant_id,submission_id,created_at DESC,id);
ALTER TABLE commerce.order_dispute_evidence_manual_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_dispute_evidence_manual_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY order_dispute_evidence_manual_reviews_tenant_policy
 ON commerce.order_dispute_evidence_manual_reviews
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_dispute_evidence_manual_review_mutation() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'DISPUTE_EVIDENCE_MANUAL_REVIEWS_APPEND_ONLY'; END; $$;
CREATE TRIGGER order_dispute_evidence_manual_reviews_immutable
 BEFORE UPDATE OR DELETE ON commerce.order_dispute_evidence_manual_reviews
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_dispute_evidence_manual_review_mutation();
COMMIT;

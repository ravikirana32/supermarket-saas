BEGIN;
CREATE TABLE marketplace.parent_order_legacy_recovery_reviews(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 review_status VARCHAR(16) NOT NULL CHECK(review_status IN ('escalated','resolved')),
 resolution_action VARCHAR(32) NOT NULL CHECK(resolution_action IN ('close_no_child_orders','escalate')),
 note VARCHAR(1000) NOT NULL CHECK(length(trim(note))>=20),
 reviewed_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),idempotency_key VARCHAR(120) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,attested_no_child_orders BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(user_id,idempotency_key),
 CHECK((resolution_action='close_no_child_orders' AND review_status='resolved' AND attested_no_child_orders=true)
 OR (resolution_action='escalate' AND review_status='escalated' AND attested_no_child_orders=false))
);
CREATE INDEX marketplace_legacy_saga_review_queue_idx ON marketplace.parent_order_legacy_recovery_reviews(user_id,parent_order_id,created_at DESC);
ALTER TABLE marketplace.parent_order_legacy_recovery_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_legacy_recovery_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_legacy_saga_review_user_isolation ON marketplace.parent_order_legacy_recovery_reviews
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
COMMIT;

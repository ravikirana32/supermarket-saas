BEGIN;
CREATE TABLE platform.marketplace_delivery_manual_release_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),run_id UUID NOT NULL,parent_order_id UUID NOT NULL,parent_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,reason VARCHAR(500) NOT NULL CHECK(length(trim(reason))>=10),
 proof JSONB NOT NULL CHECK(jsonb_typeof(proof)='object'),proof_hash CHAR(64) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','stale')),
 approved_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,approval_note VARCHAR(500),requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),approved_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,parent_order_id,parent_user_id) REFERENCES marketplace.parent_order_delivery_runs(id,parent_order_id,user_id) ON DELETE RESTRICT,
 CHECK((status='approved')=(approved_by IS NOT NULL AND approved_at IS NOT NULL)),
 CHECK(approved_by IS NULL OR approved_by<>requested_by)
);
CREATE UNIQUE INDEX marketplace_delivery_manual_release_pending_uidx ON platform.marketplace_delivery_manual_release_requests(run_id) WHERE status='pending';
CREATE INDEX marketplace_delivery_manual_release_status_idx ON platform.marketplace_delivery_manual_release_requests(status,requested_at DESC);
CREATE TABLE platform.marketplace_delivery_manual_release_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),request_id UUID NOT NULL REFERENCES platform.marketplace_delivery_manual_release_requests(id) ON DELETE RESTRICT,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('requested','approved','rejected','stale')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX marketplace_delivery_manual_release_events_idx ON platform.marketplace_delivery_manual_release_events(request_id,created_at DESC);
CREATE OR REPLACE FUNCTION platform.reject_marketplace_delivery_manual_release_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'marketplace_delivery_manual_release_events_are_append_only'; END $$;
CREATE TRIGGER marketplace_delivery_manual_release_events_no_mutation BEFORE UPDATE OR DELETE ON platform.marketplace_delivery_manual_release_events FOR EACH ROW EXECUTE FUNCTION platform.reject_marketplace_delivery_manual_release_event_mutation();
INSERT INTO identity.permissions(code,description) VALUES ('platform.marketplace.delivery.release.request','Request exceptional release of an undispatched multi-store carrier run.'),('platform.marketplace.delivery.release.approve','Approve exceptional multi-store carrier release with independent MFA operator.') ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id) SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p WHERE r.code IN ('platform_operations','platform_security') AND p.code IN ('platform.marketplace.delivery.release.request','platform.marketplace.delivery.release.approve') ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

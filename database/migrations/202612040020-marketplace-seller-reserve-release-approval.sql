BEGIN;
CREATE TABLE marketplace.parent_payment_seller_reserve_releases(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),reserve_id UUID NOT NULL UNIQUE,attempt_id UUID NOT NULL,
 parent_order_id UUID NOT NULL,user_id UUID NOT NULL,parent_child_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),currency_code CHAR(3) NOT NULL CHECK(currency_code='INR'),
 provider_payment_id VARCHAR(80) NOT NULL,recipient_account_id VARCHAR(80) NOT NULL,
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 approved_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 reason VARCHAR(1000) NOT NULL CHECK(length(trim(reason))>=20),
 idempotency_key VARCHAR(180) NOT NULL UNIQUE,request_fingerprint CHAR(64) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','approved','dispatching','outcome_unknown','pending','confirmed','failed','attention_required')),
 provider_transfer_id VARCHAR(80) UNIQUE,provider_response JSONB,failure_code VARCHAR(100),
 requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),approved_at TIMESTAMPTZ,dispatched_at TIMESTAMPTZ,confirmed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(reserve_id) REFERENCES marketplace.parent_payment_seller_reserves(id) ON DELETE RESTRICT,
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_child_id) REFERENCES marketplace.parent_order_children(id) ON DELETE RESTRICT,
 CHECK(approved_by IS NULL OR approved_by<>requested_by),
 CHECK((status='confirmed' AND confirmed_at IS NOT NULL AND provider_transfer_id IS NOT NULL) OR (status<>'confirmed' AND confirmed_at IS NULL))
);
CREATE INDEX parent_payment_seller_reserve_release_queue_idx ON marketplace.parent_payment_seller_reserve_releases(status,updated_at);
CREATE INDEX parent_payment_seller_reserve_release_store_idx ON marketplace.parent_payment_seller_reserve_releases(tenant_id,store_id,status);
ALTER TABLE marketplace.parent_payment_seller_reserve_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_payment_seller_reserve_releases_platform_read ON marketplace.parent_payment_seller_reserve_releases FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE POLICY parent_payment_seller_reserve_releases_platform_manage ON marketplace.parent_payment_seller_reserve_releases
 FOR ALL USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'))
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
CREATE POLICY parent_payment_seller_reserves_platform_manage ON marketplace.parent_payment_seller_reserves
 FOR UPDATE USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'))
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
CREATE POLICY parent_payment_seller_reserve_events_platform_insert ON marketplace.parent_payment_seller_reserve_events FOR INSERT
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
CREATE TABLE marketplace.parent_payment_seller_reserve_release_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),release_request_id UUID NOT NULL,reserve_id UUID NOT NULL,
 attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,tenant_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_key VARCHAR(220) NOT NULL,event_type VARCHAR(32) NOT NULL,metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(release_request_id) REFERENCES marketplace.parent_payment_seller_reserve_releases(id) ON DELETE RESTRICT,
 FOREIGN KEY(reserve_id) REFERENCES marketplace.parent_payment_seller_reserves(id) ON DELETE RESTRICT,
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,event_key)
);
ALTER TABLE marketplace.parent_payment_seller_reserve_release_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_seller_reserve_release_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_payment_seller_reserve_release_events_platform_read ON marketplace.parent_payment_seller_reserve_release_events FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE POLICY parent_payment_seller_reserve_release_events_platform_insert ON marketplace.parent_payment_seller_reserve_release_events FOR INSERT
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
CREATE FUNCTION marketplace.reject_seller_reserve_release_event_mutation_p399() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MARKETPLACE_SELLER_RESERVE_RELEASE_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER parent_payment_seller_reserve_release_events_append_only BEFORE UPDATE OR DELETE
 ON marketplace.parent_payment_seller_reserve_release_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_seller_reserve_release_event_mutation_p399();
COMMIT;

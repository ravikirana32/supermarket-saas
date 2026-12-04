BEGIN;
CREATE TABLE marketplace.platform_seller_reserve_policies(
 currency_code CHAR(3) PRIMARY KEY,
 enabled BOOLEAN NOT NULL DEFAULT false,
 reserve_bps INTEGER NOT NULL DEFAULT 0 CHECK(reserve_bps BETWEEN 0 AND 5000),
 hold_days INTEGER NOT NULL DEFAULT 30 CHECK(hold_days BETWEEN 1 AND 365),
 policy_version INTEGER NOT NULL DEFAULT 1 CHECK(policy_version>0),
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(NOT enabled OR reserve_bps>0)
);
ALTER TABLE marketplace.platform_seller_reserve_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.platform_seller_reserve_policies FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_seller_reserve_policy_read ON marketplace.platform_seller_reserve_policies
 FOR SELECT USING(true);
CREATE POLICY platform_seller_reserve_policy_manage ON marketplace.platform_seller_reserve_policies
 FOR ALL USING(EXISTS(
  SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'
 )) WITH CHECK(EXISTS(
  SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'
 ));
CREATE TABLE marketplace.platform_seller_reserve_policy_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),currency_code CHAR(3) NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_key VARCHAR(180) NOT NULL UNIQUE,event_type VARCHAR(24) NOT NULL CHECK(event_type='policy_updated'),
 previous_policy JSONB,new_policy JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE marketplace.platform_seller_reserve_policy_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.platform_seller_reserve_policy_events FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_seller_reserve_policy_events_read ON marketplace.platform_seller_reserve_policy_events FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE POLICY platform_seller_reserve_policy_events_insert ON marketplace.platform_seller_reserve_policy_events FOR INSERT
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
CREATE FUNCTION marketplace.reject_seller_reserve_policy_event_mutation_p398() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MARKETPLACE_SELLER_RESERVE_POLICY_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER platform_seller_reserve_policy_events_append_only BEFORE UPDATE OR DELETE
 ON marketplace.platform_seller_reserve_policy_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_seller_reserve_policy_event_mutation_p398();
CREATE TABLE marketplace.parent_payment_seller_reserves(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 parent_child_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,currency_code CHAR(3) NOT NULL CHECK(currency_code='INR'),
 gross_amount_minor BIGINT NOT NULL CHECK(gross_amount_minor>0),commission_amount_minor BIGINT NOT NULL CHECK(commission_amount_minor>=0),
 recovery_offset_minor BIGINT NOT NULL DEFAULT 0 CHECK(recovery_offset_minor>=0),reserve_bps INTEGER NOT NULL CHECK(reserve_bps BETWEEN 1 AND 5000),
 reserve_amount_minor BIGINT NOT NULL CHECK(reserve_amount_minor>0),payout_amount_minor BIGINT NOT NULL CHECK(payout_amount_minor>=0),
 policy_version INTEGER NOT NULL CHECK(policy_version>0),hold_days INTEGER NOT NULL CHECK(hold_days BETWEEN 1 AND 365),hold_until TIMESTAMPTZ,
 status VARCHAR(16) NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','held','released')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),released_at TIMESTAMPTZ,release_reason VARCHAR(100),
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_child_id) REFERENCES marketplace.parent_order_children(id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(attempt_id,parent_child_id),
 CHECK((status='reserved' AND hold_until IS NULL AND released_at IS NULL AND release_reason IS NULL) OR (status='held' AND hold_until IS NOT NULL AND released_at IS NULL AND release_reason IS NULL) OR (status='released' AND released_at IS NOT NULL AND release_reason IS NOT NULL))
);
CREATE INDEX parent_payment_seller_reserve_queue_idx ON marketplace.parent_payment_seller_reserves(status,hold_until,created_at);
CREATE INDEX parent_payment_seller_reserve_store_idx ON marketplace.parent_payment_seller_reserves(tenant_id,store_id,currency_code,status);
ALTER TABLE marketplace.parent_payment_seller_reserves ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_seller_reserves FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_payment_seller_reserves_user_policy ON marketplace.parent_payment_seller_reserves
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY parent_payment_seller_reserves_platform_read ON marketplace.parent_payment_seller_reserves FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE TABLE marketplace.parent_payment_seller_reserve_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),reserve_id UUID NOT NULL,attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL,tenant_id UUID NOT NULL,event_key VARCHAR(220) NOT NULL,event_type VARCHAR(24) NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(reserve_id) REFERENCES marketplace.parent_payment_seller_reserves(id) ON DELETE RESTRICT,
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,event_key)
);
ALTER TABLE marketplace.parent_payment_seller_reserve_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_seller_reserve_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_payment_seller_reserve_events_user_policy ON marketplace.parent_payment_seller_reserve_events
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY parent_payment_seller_reserve_events_platform_read ON marketplace.parent_payment_seller_reserve_events FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE FUNCTION marketplace.reject_seller_reserve_event_mutation_p398() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MARKETPLACE_SELLER_RESERVE_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER parent_payment_seller_reserve_events_append_only BEFORE UPDATE OR DELETE
 ON marketplace.parent_payment_seller_reserve_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_seller_reserve_event_mutation_p398();
COMMIT;

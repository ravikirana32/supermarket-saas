BEGIN;
CREATE TABLE marketplace.platform_commission_entries(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 parent_child_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,provider_code VARCHAR(60),provider_payment_id VARCHAR(80) NOT NULL,
 local_currency_code CHAR(3) NOT NULL,settlement_currency_code CHAR(3) NOT NULL,
 local_gross_amount_minor BIGINT NOT NULL CHECK(local_gross_amount_minor>=0),
 settlement_gross_amount_minor BIGINT NOT NULL CHECK(settlement_gross_amount_minor>=0),
 commission_settlement_amount_minor BIGINT NOT NULL CHECK(commission_settlement_amount_minor>0),
 commission_local_amount_minor BIGINT NOT NULL CHECK(commission_local_amount_minor>=0),
 recovery_offset_minor BIGINT NOT NULL DEFAULT 0 CHECK(recovery_offset_minor>=0),
 reserve_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(reserve_amount_minor>=0),
 seller_transfer_amount_minor BIGINT NOT NULL CHECK(seller_transfer_amount_minor>=0),
 fx_rate NUMERIC(20,8) NOT NULL CHECK(fx_rate>0),fx_source VARCHAR(80) NOT NULL,
 entry_fingerprint CHAR(64) NOT NULL,status VARCHAR(16) NOT NULL DEFAULT 'posted' CHECK(status='posted'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_child_id) REFERENCES marketplace.parent_order_children(id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(attempt_id,parent_child_id)
);
CREATE INDEX platform_commission_entries_settlement_idx ON marketplace.platform_commission_entries(settlement_currency_code,created_at DESC);
CREATE INDEX platform_commission_entries_local_idx ON marketplace.platform_commission_entries(local_currency_code,created_at DESC);
CREATE INDEX platform_commission_entries_store_idx ON marketplace.platform_commission_entries(tenant_id,store_id,created_at DESC);
ALTER TABLE marketplace.platform_commission_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.platform_commission_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_commission_entries_user_isolation ON marketplace.platform_commission_entries
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY platform_commission_entries_platform_read ON marketplace.platform_commission_entries FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE TABLE marketplace.platform_commission_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),entry_id UUID NOT NULL,attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL,tenant_id UUID NOT NULL,event_key VARCHAR(220) NOT NULL,event_type VARCHAR(32) NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(entry_id) REFERENCES marketplace.platform_commission_entries(id) ON DELETE RESTRICT,
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,event_key)
);
ALTER TABLE marketplace.platform_commission_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.platform_commission_events FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_commission_events_user_isolation ON marketplace.platform_commission_events
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY platform_commission_events_platform_read ON marketplace.platform_commission_events FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE FUNCTION marketplace.reject_platform_commission_event_mutation_p403() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'PLATFORM_COMMISSION_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER platform_commission_events_append_only BEFORE UPDATE OR DELETE
 ON marketplace.platform_commission_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_platform_commission_event_mutation_p403();
COMMIT;

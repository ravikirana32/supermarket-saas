BEGIN;
CREATE TABLE marketplace.parent_payment_fx_reconciliations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 parent_child_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 provider_payment_id VARCHAR(80) NOT NULL,provider_payment_amount_minor BIGINT NOT NULL CHECK(provider_payment_amount_minor>=0),
 provider_payment_currency_code CHAR(3) NOT NULL,local_currency_code CHAR(3) NOT NULL,settlement_currency_code CHAR(3) NOT NULL,
 local_gross_amount_minor BIGINT NOT NULL CHECK(local_gross_amount_minor>=0),
 settlement_gross_amount_minor BIGINT NOT NULL CHECK(settlement_gross_amount_minor>=0),
 calculated_settlement_amount_minor BIGINT NOT NULL CHECK(calculated_settlement_amount_minor>=0),
 fx_variance_minor BIGINT NOT NULL,allocation_variance_minor BIGINT NOT NULL,payment_total_variance_minor BIGINT NOT NULL,
 commission_amount_minor BIGINT NOT NULL CHECK(commission_amount_minor>=0),recovery_offset_minor BIGINT NOT NULL CHECK(recovery_offset_minor>=0),
 reserve_amount_minor BIGINT NOT NULL CHECK(reserve_amount_minor>=0),expected_transfer_amount_minor BIGINT NOT NULL CHECK(expected_transfer_amount_minor>=0),
 actual_transfer_amount_minor BIGINT,actual_transfer_variance_minor BIGINT,provider_transfer_id VARCHAR(80),provider_transfer_status VARCHAR(32),
 fx_rate NUMERIC(20,8),fx_source VARCHAR(80),
 status VARCHAR(32) NOT NULL CHECK(status IN ('balanced','balanced_pending_transfer','transfer_pending','transfer_failed','transfer_reversed','variance','missing_fx')),
 entry_fingerprint CHAR(64) NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_child_id) REFERENCES marketplace.parent_order_children(id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(attempt_id,parent_child_id)
);
CREATE INDEX parent_payment_fx_reconciliation_status_idx ON marketplace.parent_payment_fx_reconciliations(status,updated_at DESC);
CREATE INDEX parent_payment_fx_reconciliation_currency_idx ON marketplace.parent_payment_fx_reconciliations(settlement_currency_code,local_currency_code,created_at DESC);
CREATE INDEX parent_payment_fx_reconciliation_store_idx ON marketplace.parent_payment_fx_reconciliations(tenant_id,store_id,created_at DESC);
ALTER TABLE marketplace.parent_payment_fx_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_fx_reconciliations FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_payment_fx_reconciliations_user_isolation ON marketplace.parent_payment_fx_reconciliations
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY parent_payment_fx_reconciliations_platform_read ON marketplace.parent_payment_fx_reconciliations FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE TABLE marketplace.parent_payment_fx_reconciliation_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),reconciliation_id UUID NOT NULL,attempt_id UUID NOT NULL,parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL,tenant_id UUID NOT NULL,event_key VARCHAR(240) NOT NULL,event_type VARCHAR(32) NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(reconciliation_id) REFERENCES marketplace.parent_payment_fx_reconciliations(id) ON DELETE RESTRICT,
 FOREIGN KEY(attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,event_key)
);
ALTER TABLE marketplace.parent_payment_fx_reconciliation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_fx_reconciliation_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_payment_fx_reconciliation_events_user_isolation ON marketplace.parent_payment_fx_reconciliation_events
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY parent_payment_fx_reconciliation_events_platform_read ON marketplace.parent_payment_fx_reconciliation_events FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE FUNCTION marketplace.reject_parent_payment_fx_reconciliation_event_mutation_p407() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MARKETPLACE_FX_RECONCILIATION_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER parent_payment_fx_reconciliation_events_append_only BEFORE UPDATE OR DELETE
 ON marketplace.parent_payment_fx_reconciliation_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_payment_fx_reconciliation_event_mutation_p407();
COMMIT;

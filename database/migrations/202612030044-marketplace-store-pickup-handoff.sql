BEGIN;
CREATE TABLE commerce.marketplace_pickup_legs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,parent_user_id UUID NOT NULL,
 parent_run_id UUID NOT NULL,parent_leg_id UUID NOT NULL,parent_order_id UUID NOT NULL,child_order_id UUID NOT NULL,
 pickup_code_hash CHAR(64) NOT NULL,slot_starts_at TIMESTAMPTZ NOT NULL,slot_ends_at TIMESTAMPTZ NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','ready_for_pickup','collected','attention_required')),
 cod_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(cod_amount_minor>=0),currency_code CHAR(3) NOT NULL,
 cod_status VARCHAR(16) NOT NULL DEFAULT 'not_required' CHECK(cod_status IN ('not_required','pending','collected')),
 cod_collected_minor BIGINT NOT NULL DEFAULT 0 CHECK(cod_collected_minor>=0),cod_reference VARCHAR(180),ready_at TIMESTAMPTZ,collected_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(child_order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,parent_run_id,parent_leg_id),UNIQUE(id,tenant_id),CHECK(slot_ends_at>slot_starts_at),
 CHECK((cod_status='collected' AND cod_collected_minor=cod_amount_minor AND cod_reference IS NOT NULL) OR cod_status<>'collected'));
CREATE INDEX marketplace_pickup_legs_store_queue_idx ON commerce.marketplace_pickup_legs(tenant_id,store_id,slot_starts_at,status);
ALTER TABLE commerce.marketplace_pickup_legs ENABLE ROW LEVEL SECURITY;ALTER TABLE commerce.marketplace_pickup_legs FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_pickup_legs_tenant_isolation ON commerce.marketplace_pickup_legs USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE TABLE commerce.marketplace_pickup_leg_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,pickup_leg_id UUID NOT NULL,event_type VARCHAR(32) NOT NULL,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(pickup_leg_id,tenant_id) REFERENCES commerce.marketplace_pickup_legs(id,tenant_id) ON DELETE RESTRICT,UNIQUE(tenant_id,pickup_leg_id,id));
CREATE INDEX marketplace_pickup_leg_events_idx ON commerce.marketplace_pickup_leg_events(tenant_id,pickup_leg_id,created_at);
ALTER TABLE commerce.marketplace_pickup_leg_events ENABLE ROW LEVEL SECURITY;ALTER TABLE commerce.marketplace_pickup_leg_events FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_pickup_leg_events_tenant_isolation ON commerce.marketplace_pickup_leg_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION commerce.reject_marketplace_pickup_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'marketplace_pickup_events_are_append_only'; END $$;
CREATE TRIGGER marketplace_pickup_leg_events_no_update_delete BEFORE UPDATE OR DELETE ON commerce.marketplace_pickup_leg_events FOR EACH ROW EXECUTE FUNCTION commerce.reject_marketplace_pickup_event_mutation();
COMMIT;

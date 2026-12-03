BEGIN;
CREATE TABLE marketplace.parent_order_pickup_runs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_order_id UUID NOT NULL,user_id UUID NOT NULL,status VARCHAR(24) NOT NULL DEFAULT 'scheduled'
  CHECK(status IN ('scheduled','partially_ready','ready','partially_collected','completed','attention_required','cancelled')),
 idempotency_key VARCHAR(180) NOT NULL,request_fingerprint CHAR(64) NOT NULL,pickup_count INTEGER NOT NULL CHECK(pickup_count BETWEEN 2 AND 12),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(parent_order_id,user_id),UNIQUE(id,parent_order_id,user_id),UNIQUE(user_id,idempotency_key));
CREATE TABLE marketplace.parent_order_pickup_legs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),run_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 child_order_id UUID NOT NULL,sequence_number INTEGER NOT NULL CHECK(sequence_number BETWEEN 1 AND 12),store_name VARCHAR(180) NOT NULL,
 pickup_address JSONB NOT NULL CHECK(jsonb_typeof(pickup_address)='object'),slot_starts_at TIMESTAMPTZ NOT NULL,slot_ends_at TIMESTAMPTZ NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','ready_for_pickup','collected','attention_required')),
 pickup_code_hash CHAR(64) NOT NULL,cod_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(cod_amount_minor>=0),currency_code CHAR(3) NOT NULL,
 cod_status VARCHAR(16) NOT NULL DEFAULT 'not_required' CHECK(cod_status IN ('not_required','pending','collected')),
 cod_collected_minor BIGINT NOT NULL DEFAULT 0 CHECK(cod_collected_minor>=0),cod_reference VARCHAR(180),ready_at TIMESTAMPTZ,collected_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,parent_order_id,user_id) REFERENCES marketplace.parent_order_pickup_runs(id,parent_order_id,user_id) ON DELETE RESTRICT,
 UNIQUE(run_id,child_order_id),UNIQUE(id,run_id,parent_order_id,user_id),CHECK(slot_ends_at>slot_starts_at),
 CHECK((cod_status='collected' AND cod_collected_minor=cod_amount_minor AND cod_reference IS NOT NULL) OR cod_status<>'collected'));
CREATE INDEX parent_order_pickup_legs_tenant_idx ON marketplace.parent_order_pickup_legs(tenant_id,store_id,slot_starts_at);
CREATE TABLE marketplace.parent_order_pickup_run_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),run_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,event_type VARCHAR(48) NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,parent_order_id,user_id) REFERENCES marketplace.parent_order_pickup_runs(id,parent_order_id,user_id) ON DELETE RESTRICT);
ALTER TABLE marketplace.parent_order_pickup_runs ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_pickup_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_pickup_runs_user_isolation ON marketplace.parent_order_pickup_runs USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_pickup_legs ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_pickup_legs FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_pickup_legs_user_isolation ON marketplace.parent_order_pickup_legs USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_pickup_run_events ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_pickup_run_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_pickup_run_events_user_isolation ON marketplace.parent_order_pickup_run_events USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION marketplace.reject_parent_order_pickup_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'parent_order_pickup_events_are_append_only'; END $$;
CREATE TRIGGER parent_order_pickup_events_no_update_delete BEFORE UPDATE OR DELETE ON marketplace.parent_order_pickup_run_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_order_pickup_event_mutation();
COMMIT;

BEGIN;
CREATE TABLE delivery.external_carrier_native_transitions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 delivery_id UUID NOT NULL,
 carrier_run_id UUID NOT NULL,
 native_status VARCHAR(24) NOT NULL CHECK(native_status IN ('picked_up','in_transit')),
 from_status VARCHAR(24) NOT NULL,
 to_status VARCHAR(24) NOT NULL CHECK(to_status=native_status),
 carrier_status VARCHAR(32) NOT NULL CHECK(carrier_status IN ('picked_up','in_transit','awaiting_recipient_proof')),
 carrier_tracking_code VARCHAR(100) NOT NULL,
 carrier_occurred_at TIMESTAMPTZ,
 actor_user_id UUID NOT NULL,
 note VARCHAR(500),
 applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(delivery_id,tenant_id) REFERENCES delivery.deliveries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,delivery_id,native_status)
);
CREATE INDEX external_carrier_native_transitions_delivery_idx ON delivery.external_carrier_native_transitions(tenant_id,delivery_id,applied_at);
ALTER TABLE delivery.external_carrier_native_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.external_carrier_native_transitions FORCE ROW LEVEL SECURITY;
CREATE POLICY external_carrier_native_transitions_tenant_isolation ON delivery.external_carrier_native_transitions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION delivery.reject_external_carrier_native_transition_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN RAISE EXCEPTION 'external_carrier_native_transitions_are_append_only'; END $$;
CREATE TRIGGER external_carrier_native_transitions_no_update_delete BEFORE UPDATE OR DELETE ON delivery.external_carrier_native_transitions
 FOR EACH ROW EXECUTE FUNCTION delivery.reject_external_carrier_native_transition_mutation();
COMMIT;

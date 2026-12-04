BEGIN;
CREATE TABLE delivery.slot_special_hours(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 special_date DATE NOT NULL,
 is_closed BOOLEAN NOT NULL DEFAULT false,
 opens_at TIME,
 closes_at TIME,
 capacity_override INTEGER CHECK(capacity_override IS NULL OR capacity_override BETWEEN 1 AND 1000),
 reason VARCHAR(240),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,store_id,special_date),
 UNIQUE(id,tenant_id,store_id),
 CHECK((is_closed AND opens_at IS NULL AND closes_at IS NULL) OR (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at>opens_at))
);
CREATE INDEX delivery_slot_special_hours_date_idx ON delivery.slot_special_hours(tenant_id,store_id,special_date);
ALTER TABLE delivery.slot_special_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.slot_special_hours FORCE ROW LEVEL SECURITY;
CREATE POLICY delivery_slot_special_hours_tenant_policy ON delivery.slot_special_hours
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

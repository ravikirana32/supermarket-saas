BEGIN;
CREATE TABLE delivery.slot_recurring_holiday_templates(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 rule_type VARCHAR(16) NOT NULL CHECK(rule_type IN ('fixed_date','nth_weekday')),
 month SMALLINT NOT NULL CHECK(month BETWEEN 1 AND 12),
 day SMALLINT,
 weekday SMALLINT,
 ordinal SMALLINT,
 reason VARCHAR(240),
 active BOOLEAN NOT NULL DEFAULT true,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(id,tenant_id,store_id),
 CHECK((rule_type='fixed_date' AND day BETWEEN 1 AND 31 AND weekday IS NULL AND ordinal IS NULL)
  OR (rule_type='nth_weekday' AND day IS NULL AND weekday BETWEEN 0 AND 6 AND ordinal IN (-1,1,2,3,4,5)))
);
CREATE UNIQUE INDEX delivery_recurring_holiday_rule_unique ON delivery.slot_recurring_holiday_templates
 (tenant_id,store_id,rule_type,month,COALESCE(day,0),COALESCE(weekday,-1),COALESCE(ordinal,0));
CREATE INDEX delivery_recurring_holiday_active_idx ON delivery.slot_recurring_holiday_templates(tenant_id,store_id,month) WHERE active=true;
ALTER TABLE delivery.slot_recurring_holiday_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.slot_recurring_holiday_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY delivery_recurring_holiday_tenant_policy ON delivery.slot_recurring_holiday_templates
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

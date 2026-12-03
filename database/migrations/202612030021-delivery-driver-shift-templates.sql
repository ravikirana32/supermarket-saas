BEGIN;
CREATE TABLE delivery.driver_shift_templates(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,driver_user_id UUID NOT NULL,
 weekday SMALLINT NOT NULL CHECK(weekday BETWEEN 0 AND 6),
 starts_at_local TIME NOT NULL,ends_at_local TIME NOT NULL,timezone VARCHAR(80) NOT NULL,
 valid_from DATE NOT NULL,valid_until DATE,status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')),
 note VARCHAR(240),created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,store_id,driver_user_id) REFERENCES delivery.driver_profiles(tenant_id,store_id,user_id) ON DELETE RESTRICT,
 CHECK(valid_until IS NULL OR valid_until>=valid_from),CHECK(starts_at_local<>ends_at_local)
);
CREATE INDEX driver_shift_template_lookup_idx ON delivery.driver_shift_templates(tenant_id,store_id,driver_user_id,weekday,status,valid_from,valid_until);
ALTER TABLE delivery.driver_availability_windows ADD COLUMN template_id UUID REFERENCES delivery.driver_shift_templates(id) ON DELETE RESTRICT;
ALTER TABLE delivery.driver_availability_windows ADD COLUMN template_occurrence_date DATE;
CREATE UNIQUE INDEX driver_availability_template_occurrence_idx
 ON delivery.driver_availability_windows(template_id,template_occurrence_date) WHERE template_id IS NOT NULL;
ALTER TABLE delivery.driver_shift_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.driver_shift_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_shift_templates_tenant_isolation ON delivery.driver_shift_templates
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

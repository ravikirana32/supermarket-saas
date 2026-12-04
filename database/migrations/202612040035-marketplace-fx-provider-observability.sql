BEGIN;
CREATE TABLE marketplace.fx_provider_observations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 base_currency_code CHAR(3) NOT NULL,
 quote_currency_code CHAR(3) NOT NULL,
 provider_source VARCHAR(80) NOT NULL,
 status VARCHAR(12) NOT NULL CHECK(status IN ('success','failure')),
 latency_ms INTEGER NOT NULL CHECK(latency_ms>=0),
 quote_as_of TIMESTAMPTZ,
 failure_code VARCHAR(80),
 observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(base_currency_code<>quote_currency_code),
 CHECK((status='success' AND quote_as_of IS NOT NULL AND failure_code IS NULL)
    OR (status='failure' AND failure_code IS NOT NULL))
);
CREATE INDEX fx_provider_observations_pair_time_idx ON marketplace.fx_provider_observations(base_currency_code,quote_currency_code,observed_at DESC);
CREATE INDEX fx_provider_observations_user_time_idx ON marketplace.fx_provider_observations(user_id,observed_at DESC);
ALTER TABLE marketplace.fx_provider_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.fx_provider_observations FORCE ROW LEVEL SECURITY;
CREATE POLICY fx_provider_observations_user_isolation ON marketplace.fx_provider_observations
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY fx_provider_observations_platform_read ON marketplace.fx_provider_observations FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE FUNCTION marketplace.reject_fx_provider_observation_mutation_p435() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MARKETPLACE_FX_PROVIDER_OBSERVATIONS_APPEND_ONLY'; END $$;
CREATE TRIGGER fx_provider_observations_append_only BEFORE UPDATE OR DELETE ON marketplace.fx_provider_observations
 FOR EACH ROW EXECUTE FUNCTION marketplace.reject_fx_provider_observation_mutation_p435();
COMMIT;

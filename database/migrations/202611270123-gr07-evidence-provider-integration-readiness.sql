BEGIN;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence_provider_config (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider_code TEXT NOT NULL UNIQUE CHECK (provider_code ~ '^[a-z][a-z0-9._-]{2,79}$'),
  provider_type TEXT NOT NULL CHECK (provider_type IN ('s3_compatible','https_gateway','azure_blob','gcs')),
  endpoint TEXT NOT NULL CHECK (endpoint ~ '^https://'),
  credential_reference TEXT NOT NULL CHECK (credential_reference ~ '^secret://'),
  bucket_or_container TEXT NOT NULL CHECK (length(bucket_or_container) BETWEEN 3 AND 128),
  region TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  configuration_status TEXT NOT NULL CHECK (configuration_status IN ('draft','valid','disabled','invalid')),
  configured_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  updated_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  note TEXT NOT NULL CHECK (length(btrim(note)) BETWEEN 8 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_evidence_provider_one_enabled_idx
 ON identity.notification_oncall_manual_repair_evidence_provider_config(enabled) WHERE enabled;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence_provider_health_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider_config_id BIGINT NOT NULL REFERENCES identity.notification_oncall_manual_repair_evidence_provider_config(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('healthy','unhealthy','not_configured')),
  error_code TEXT,
  provider_request_id TEXT,
  checked_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS notification_oncall_evidence_provider_health_history_idx
 ON identity.notification_oncall_manual_repair_evidence_provider_health_events(provider_config_id,checked_at DESC,id DESC);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_evidence_provider_health_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'evidence provider health history is append-only' USING ERRCODE='55000'; END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_evidence_provider_health_immutable_trg
 ON identity.notification_oncall_manual_repair_evidence_provider_health_events;
CREATE TRIGGER notification_oncall_evidence_provider_health_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_manual_repair_evidence_provider_health_events
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_evidence_provider_health_mutation();
REVOKE UPDATE,DELETE,TRUNCATE ON identity.notification_oncall_manual_repair_evidence_provider_health_events FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_manual_repair_evidence_provider_config IS
 'P154 provider configuration metadata only. Credential references point to an external secret manager; secret material is never stored here.';
COMMENT ON TABLE identity.notification_oncall_manual_repair_evidence_provider_health_events IS
 'P154 append-only provider health-check history. Health checks do not prove evidence retrieval or deletion capability.';

COMMIT;

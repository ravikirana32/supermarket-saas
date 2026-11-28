BEGIN;

CREATE TABLE IF NOT EXISTS identity.evidence_audit_provider_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  provider_code VARCHAR(64) NOT NULL CHECK(provider_code ~ '^[a-z][a-z0-9_-]{1,63}$'),
  display_name VARCHAR(120) NOT NULL,
  endpoint_origin TEXT NOT NULL CHECK(endpoint_origin ~ '^https://[^/?#]+$'),
  certification_id UUID NOT NULL REFERENCES identity.evidence_audit_provider_certifications(id) ON DELETE RESTRICT,
  status VARCHAR(20) NOT NULL CHECK(status IN ('PENDING_REVIEW','ACTIVE','SUSPENDED','REVOKED')),
  active_credential_id UUID,
  pending_credential_id UUID,
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  revoked_by TEXT,
  revoked_at TIMESTAMPTZ,
  revocation_reason TEXT,
  credentials_rotated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,provider_code),
  UNIQUE(tenant_id,id),
  CHECK(approved_by IS NULL OR approved_by<>requested_by),
  CHECK((status='REVOKED' AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL AND active_credential_id IS NULL)
     OR status<>'REVOKED')
);
CREATE INDEX IF NOT EXISTS evidence_audit_provider_registry_status_idx
  ON identity.evidence_audit_provider_registry(tenant_id,status,provider_code);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_provider_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  provider_id UUID NOT NULL,
  credential_version INTEGER NOT NULL CHECK(credential_version>0),
  secret_reference TEXT NOT NULL CHECK(secret_reference ~ '^(vault|aws-sm|gcp-sm|azure-kv)://[A-Za-z0-9._/-]{3,280}(#[A-Za-z0-9._-]{1,64})?$'),
  status VARCHAR(12) NOT NULL CHECK(status IN ('PENDING','ACTIVE','RETIRED','REVOKED')),
  requested_by TEXT NOT NULL,
  activated_by TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_at TIMESTAMPTZ,
  retired_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,provider_id) REFERENCES identity.evidence_audit_provider_registry(tenant_id,id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,provider_id,id),
  UNIQUE(tenant_id,provider_id,credential_version),
  CHECK(activated_by IS NULL OR activated_by<>requested_by)
);
CREATE INDEX IF NOT EXISTS evidence_audit_provider_credentials_recent_idx
  ON identity.evidence_audit_provider_credentials(tenant_id,provider_id,credential_version DESC);

ALTER TABLE identity.evidence_audit_provider_registry
  ADD CONSTRAINT evidence_audit_provider_registry_active_credential_fk
  FOREIGN KEY(tenant_id,id,active_credential_id)
  REFERENCES identity.evidence_audit_provider_credentials(tenant_id,provider_id,id)
  DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE identity.evidence_audit_provider_registry
  ADD CONSTRAINT evidence_audit_provider_registry_pending_credential_fk
  FOREIGN KEY(tenant_id,id,pending_credential_id)
  REFERENCES identity.evidence_audit_provider_credentials(tenant_id,provider_id,id)
  DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE IF NOT EXISTS identity.evidence_audit_provider_lifecycle_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  provider_id UUID NOT NULL,
  command_id UUID NOT NULL,
  event_type VARCHAR(40) NOT NULL CHECK(event_type IN ('REGISTRATION_REQUESTED','REGISTRATION_APPROVED','REGISTRATION_REJECTED','CREDENTIAL_ROTATION_REQUESTED','CREDENTIAL_ROTATION_ACTIVATED','PROVIDER_SUSPENDED','PROVIDER_REVOKED')),
  actor_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK(length(btrim(reason))>=8),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  FOREIGN KEY(tenant_id,provider_id) REFERENCES identity.evidence_audit_provider_registry(tenant_id,id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,command_id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_provider_lifecycle_events_recent_idx
  ON identity.evidence_audit_provider_lifecycle_events(tenant_id,provider_id,occurred_at DESC);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_provider_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(240) NOT NULL,
  source VARCHAR(24) NOT NULL CHECK(source IN ('AUDIT_WORKER','AUDIT_OUTBOX','AUDIT_INTEGRITY','PROVIDER','MANUAL')),
  signal_code VARCHAR(80) NOT NULL,
  severity VARCHAR(12) NOT NULL CHECK(severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  source_reference VARCHAR(180),
  summary VARCHAR(500) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','ACKNOWLEDGED','MITIGATING','RESOLVED','CLOSED')),
  occurrence_count INTEGER NOT NULL DEFAULT 1 CHECK(occurrence_count>0),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_by TEXT,
  resolved_by TEXT,
  closed_by TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
  last_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,idempotency_key),
  UNIQUE(tenant_id,id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_provider_incidents_open_idx
  ON identity.evidence_audit_provider_incidents(tenant_id,severity,last_seen_at DESC)
  WHERE status IN ('OPEN','ACKNOWLEDGED','MITIGATING');

CREATE TABLE IF NOT EXISTS identity.evidence_audit_provider_incident_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  incident_id UUID NOT NULL,
  command_id UUID NOT NULL,
  event_type VARCHAR(32) NOT NULL CHECK(event_type IN ('SIGNAL_OBSERVED','ACKNOWLEDGED','MITIGATING','RESOLVED','CLOSED','ESCALATED')),
  actor_id TEXT,
  reason TEXT NOT NULL CHECK(length(btrim(reason))>=8),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  FOREIGN KEY(tenant_id,incident_id) REFERENCES identity.evidence_audit_provider_incidents(tenant_id,id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,command_id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_provider_incident_events_recent_idx
  ON identity.evidence_audit_provider_incident_events(tenant_id,incident_id,occurred_at DESC);

CREATE OR REPLACE FUNCTION identity.reject_p209_append_only_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'P209 provider lifecycle and incident history is append-only';
END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_provider_lifecycle_events_immutable ON identity.evidence_audit_provider_lifecycle_events;
CREATE TRIGGER evidence_audit_provider_lifecycle_events_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_provider_lifecycle_events
FOR EACH ROW EXECUTE FUNCTION identity.reject_p209_append_only_mutation();
DROP TRIGGER IF EXISTS evidence_audit_provider_incident_events_immutable ON identity.evidence_audit_provider_incident_events;
CREATE TRIGGER evidence_audit_provider_incident_events_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_provider_incident_events
FOR EACH ROW EXECUTE FUNCTION identity.reject_p209_append_only_mutation();

CREATE OR REPLACE FUNCTION identity.guard_p209_provider_registry_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.provider_code IS DISTINCT FROM OLD.provider_code
     OR NEW.display_name IS DISTINCT FROM OLD.display_name OR NEW.endpoint_origin IS DISTINCT FROM OLD.endpoint_origin
     OR NEW.certification_id IS DISTINCT FROM OLD.certification_id OR NEW.requested_by IS DISTINCT FROM OLD.requested_by THEN
    RAISE EXCEPTION 'P209 provider identity and certification binding are immutable';
  END IF;
  IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'P209 provider revision must advance exactly once'; END IF;
  IF OLD.status='PENDING_REVIEW' AND NEW.status NOT IN ('PENDING_REVIEW','ACTIVE','REVOKED') THEN
    RAISE EXCEPTION 'P209 provider registration transition is invalid';
  ELSIF OLD.status='ACTIVE' AND NEW.status NOT IN ('ACTIVE','SUSPENDED','REVOKED') THEN
    RAISE EXCEPTION 'P209 active provider transition is invalid';
  ELSIF OLD.status='SUSPENDED' AND NEW.status NOT IN ('SUSPENDED','ACTIVE','REVOKED') THEN
    RAISE EXCEPTION 'P209 suspended provider transition is invalid';
  ELSIF OLD.status='REVOKED' AND NEW.status<>'REVOKED' THEN
    RAISE EXCEPTION 'P209 revoked provider cannot be reactivated';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_provider_registry_guard ON identity.evidence_audit_provider_registry;
CREATE TRIGGER evidence_audit_provider_registry_guard
BEFORE UPDATE ON identity.evidence_audit_provider_registry
FOR EACH ROW EXECUTE FUNCTION identity.guard_p209_provider_registry_mutation();

CREATE OR REPLACE FUNCTION identity.reject_p209_credential_reference_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' OR NEW.secret_reference IS DISTINCT FROM OLD.secret_reference
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.provider_id IS DISTINCT FROM OLD.provider_id
     OR NEW.credential_version IS DISTINCT FROM OLD.credential_version
     OR NEW.requested_by IS DISTINCT FROM OLD.requested_by THEN
    RAISE EXCEPTION 'P209 credential references and identity are immutable';
  END IF;
  IF OLD.status='PENDING' AND NEW.status NOT IN ('PENDING','ACTIVE','REVOKED') THEN
    RAISE EXCEPTION 'P209 pending credential transition is invalid';
  ELSIF OLD.status='ACTIVE' AND NEW.status NOT IN ('ACTIVE','RETIRED','REVOKED') THEN
    RAISE EXCEPTION 'P209 active credential transition is invalid';
  ELSIF OLD.status IN ('RETIRED','REVOKED') AND NEW.status<>OLD.status THEN
    RAISE EXCEPTION 'P209 retired or revoked credential cannot be reactivated';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_provider_credentials_reference_immutable ON identity.evidence_audit_provider_credentials;
CREATE TRIGGER evidence_audit_provider_credentials_reference_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_provider_credentials
FOR EACH ROW EXECUTE FUNCTION identity.reject_p209_credential_reference_mutation();

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'evidence_audit_provider_registry','evidence_audit_provider_credentials',
    'evidence_audit_provider_lifecycle_events','evidence_audit_provider_incidents',
    'evidence_audit_provider_incident_events'
  ] LOOP
    EXECUTE format('ALTER TABLE identity.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE identity.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON identity.%I',t||'_tenant_policy',t);
    EXECUTE format('CREATE POLICY %I ON identity.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_policy',t);
  END LOOP;
END;
$$;

INSERT INTO identity.permissions(code,description) VALUES
 ('platform.evidence_audit.provider.register','Request registration of a sandbox-certified evidence provider.'),
 ('platform.evidence_audit.provider.approve','Approve evidence provider registration with independent MFA review.'),
 ('platform.evidence_audit.provider.rotate','Request and activate an evidence-provider secret reference rotation.'),
 ('platform.evidence_audit.provider.revoke','Revoke an evidence provider and disable its active credential reference.'),
 ('platform.evidence_audit.incident.read','Read tenant-scoped evidence audit and provider incidents.'),
 ('platform.evidence_audit.incident.manage','Acknowledge, mitigate, resolve and close evidence audit incidents.')
ON CONFLICT(code) DO NOTHING;

COMMENT ON TABLE identity.evidence_audit_provider_registry IS
  'Tenant provider lifecycle registry. Registration requires a recent sandbox certificate; production use is not implied by ACTIVE.';
COMMENT ON TABLE identity.evidence_audit_provider_credentials IS
  'Stores secret-manager references only, never secret material. Reference identity is immutable; lifecycle status changes are audited.';
COMMENT ON TABLE identity.evidence_audit_provider_lifecycle_events IS
  'Append-only, command-idempotent registration, approval, rotation and revocation history.';
COMMENT ON TABLE identity.evidence_audit_provider_incidents IS
  'Tenant-scoped operational incident state with revision-based transitions.';
COMMENT ON TABLE identity.evidence_audit_provider_incident_events IS
  'Append-only signal, acknowledgement, mitigation, resolution and closure evidence.';

COMMIT;
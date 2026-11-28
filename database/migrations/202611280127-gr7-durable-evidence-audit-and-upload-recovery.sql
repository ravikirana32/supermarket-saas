BEGIN;

CREATE TABLE IF NOT EXISTS identity.evidence_audit_heads (
  tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  next_sequence BIGINT NOT NULL DEFAULT 1 CHECK (next_sequence > 0),
  last_hash CHAR(64) NOT NULL DEFAULT 'GENESIS',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((next_sequence = 1 AND last_hash = 'GENESIS') OR (next_sequence > 1 AND last_hash ~ '^[0-9a-f]{64}$'))
);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  event_id UUID NOT NULL,
  sequence BIGINT NOT NULL CHECK (sequence > 0),
  previous_hash CHAR(64) NOT NULL,
  event_hash CHAR(64) NOT NULL CHECK (event_hash ~ '^[0-9a-f]{64}$'),
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) > 0),
  action TEXT NOT NULL CHECK (length(btrim(action)) > 0),
  resource_type VARCHAR(80) NOT NULL,
  resource_id TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  outcome VARCHAR(16) NOT NULL CHECK (outcome IN ('SUCCESS','DENIED','FAILED','PENDING')),
  request_id TEXT,
  correlation_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, event_id),
  UNIQUE (tenant_id, sequence),
  CHECK (previous_hash = 'GENESIS' OR previous_hash ~ '^[0-9a-f]{64}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS evidence_audit_events_request_idempotency_uq\n  ON identity.evidence_audit_events(tenant_id,request_id) WHERE request_id IS NOT NULL;\nCREATE INDEX IF NOT EXISTS evidence_audit_events_tenant_time_idx
  ON identity.evidence_audit_events(tenant_id, occurred_at DESC, sequence DESC);
CREATE INDEX IF NOT EXISTS evidence_audit_events_resource_idx
  ON identity.evidence_audit_events(tenant_id, resource_type, resource_id, sequence DESC);

CREATE OR REPLACE FUNCTION identity.reject_evidence_audit_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'evidence audit events are append-only';
END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_events_immutable ON identity.evidence_audit_events;
CREATE TRIGGER evidence_audit_events_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_events
FOR EACH ROW EXECUTE FUNCTION identity.reject_evidence_audit_event_mutation();

CREATE TABLE IF NOT EXISTS identity.evidence_audit_delivery_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  event_id UUID NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','delivered','failed','dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 12 CHECK (max_attempts BETWEEN 1 AND 50),
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  last_error_code VARCHAR(100),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id,event_id)
    REFERENCES identity.evidence_audit_events(tenant_id,event_id) ON DELETE RESTRICT,
  UNIQUE (tenant_id,event_id),
  CHECK ((status='processing' AND lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL)
      OR status<>'processing')
);
CREATE INDEX IF NOT EXISTS evidence_audit_outbox_claim_idx
  ON identity.evidence_audit_delivery_outbox(available_at,created_at)
  WHERE status IN ('pending','failed','processing');

CREATE TABLE IF NOT EXISTS identity.evidence_upload_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  evidence_id UUID,
  request_id TEXT NOT NULL,
  object_key TEXT NOT NULL,
  expected_sha256 CHAR(64) NOT NULL CHECK (expected_sha256 ~ '^[0-9a-f]{64}$'),
  expected_bytes BIGINT NOT NULL CHECK (expected_bytes > 0),
  media_type TEXT NOT NULL,
  provider_version_id TEXT,
  provider_sha256 CHAR(64) CHECK (provider_sha256 IS NULL OR provider_sha256 ~ '^[0-9a-f]{64}$'),
  provider_bytes BIGINT CHECK (provider_bytes IS NULL OR provider_bytes >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'CREATED'
    CHECK (status IN ('CREATED','UPLOAD_STARTED','UPLOADED','COMMITTED','RECONCILE_REQUIRED','ORPHANED','TOMBSTONE_PENDING','TOMBSTONED','RETAINED','FAILED')),
  retryable BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  last_error_code VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id,request_id),
  UNIQUE (tenant_id,object_key,provider_version_id)
);
CREATE INDEX IF NOT EXISTS evidence_upload_intents_recovery_idx
  ON identity.evidence_upload_intents(updated_at)
  WHERE status IN ('UPLOAD_STARTED','UPLOADED','RECONCILE_REQUIRED','ORPHANED','TOMBSTONE_PENDING');

CREATE TABLE IF NOT EXISTS identity.evidence_upload_reconciliation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  upload_intent_id UUID NOT NULL REFERENCES identity.evidence_upload_intents(id) ON DELETE RESTRICT,
  action VARCHAR(40) NOT NULL CHECK (action IN ('RETRY_CONDITIONAL_PUT','VERIFY_METADATA','MARK_ORPHANED','KEEP_COMMITTED','QUARANTINE_MISMATCH','REQUEST_TOMBSTONE','TOMBSTONE_BLOCKED','MARK_FAILED','MANUAL_REVIEW')),
  provider_status VARCHAR(24),
  observed_sha256 CHAR(64),
  observed_bytes BIGINT,
  legal_hold BOOLEAN,
  retention_active BOOLEAN,
  reason_code VARCHAR(100) NOT NULL,
  reconciliation_id UUID NOT NULL,
  actor_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS evidence_upload_reconciliation_history_idx
  ON identity.evidence_upload_reconciliation_runs(tenant_id,upload_intent_id,created_at DESC);

-- Audit event rows and reconciliation history are immutable evidence.
CREATE OR REPLACE FUNCTION identity.reject_evidence_upload_reconciliation_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'evidence upload reconciliation history is append-only';
END;
$$;
DROP TRIGGER IF EXISTS evidence_upload_reconciliation_immutable ON identity.evidence_upload_reconciliation_runs;
CREATE TRIGGER evidence_upload_reconciliation_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_upload_reconciliation_runs
FOR EACH ROW EXECUTE FUNCTION identity.reject_evidence_upload_reconciliation_mutation();

ALTER TABLE identity.evidence_audit_heads ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_heads FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_heads_tenant_policy ON identity.evidence_audit_heads;
CREATE POLICY evidence_audit_heads_tenant_policy ON identity.evidence_audit_heads
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_events_tenant_policy ON identity.evidence_audit_events;
CREATE POLICY evidence_audit_events_tenant_policy ON identity.evidence_audit_events
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_delivery_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_delivery_outbox FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_delivery_outbox_tenant_policy ON identity.evidence_audit_delivery_outbox;
CREATE POLICY evidence_audit_delivery_outbox_tenant_policy ON identity.evidence_audit_delivery_outbox
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_upload_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_upload_intents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_upload_intents_tenant_policy ON identity.evidence_upload_intents;
CREATE POLICY evidence_upload_intents_tenant_policy ON identity.evidence_upload_intents
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_upload_reconciliation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_upload_reconciliation_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_upload_reconciliation_tenant_policy ON identity.evidence_upload_reconciliation_runs;
CREATE POLICY evidence_upload_reconciliation_tenant_policy ON identity.evidence_upload_reconciliation_runs
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

COMMENT ON TABLE identity.evidence_audit_events IS
  'Append-only per-tenant evidence audit chain. Application must lock evidence_audit_heads row, calculate canonical SHA-256 and insert event/update head/enqueue delivery in one transaction.';
COMMENT ON TABLE identity.evidence_audit_delivery_outbox IS
  'Transactional outbox for audit event delivery. External delivery never owns the source-of-truth audit event.';
COMMENT ON TABLE identity.evidence_upload_intents IS
  'Durable upload intent journal. Reserve before provider I/O; reconcile ambiguous provider outcomes before retry or cleanup.';
COMMENT ON TABLE identity.evidence_upload_reconciliation_runs IS
  'Append-only evidence upload recovery and reconciliation decisions.';

COMMIT;

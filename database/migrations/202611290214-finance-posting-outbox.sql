BEGIN;
CREATE TABLE finance.posting_outbox(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 store_id UUID NOT NULL,
 source_type VARCHAR(32) NOT NULL CHECK(source_type IN ('pos_bill','commerce_order','pos_refund','commerce_refund')),
 source_id UUID NOT NULL,
 idempotency_key VARCHAR(180) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 payload JSONB NOT NULL DEFAULT '{}'::jsonb,
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','completed','dead_letter')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 max_attempts INTEGER NOT NULL DEFAULT 12 CHECK(max_attempts BETWEEN 1 AND 1000),
 available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 locked_at TIMESTAMPTZ,
 locked_by VARCHAR(120),
 completed_at TIMESTAMPTZ,
 last_error TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(tenant_id,source_type,source_id),
 UNIQUE(id,tenant_id),
 CHECK((status='processing' AND locked_at IS NOT NULL AND locked_by IS NOT NULL) OR status<>'processing'),
 CHECK((status='completed' AND completed_at IS NOT NULL) OR status<>'completed')
);
CREATE INDEX finance_posting_outbox_ready_idx ON finance.posting_outbox(tenant_id,status,available_at,created_at);
CREATE INDEX finance_posting_outbox_stale_idx ON finance.posting_outbox(tenant_id,locked_at) WHERE status='processing';
CREATE INDEX finance_posting_outbox_source_idx ON finance.posting_outbox(tenant_id,source_type,source_id);
CREATE TABLE finance.posting_outbox_attempts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 outbox_id UUID NOT NULL,
 attempt_number INTEGER NOT NULL CHECK(attempt_number>0),
 outcome VARCHAR(20) NOT NULL CHECK(outcome IN ('started','succeeded','retry','dead_letter','operator_retry')),
 error_message TEXT,
 worker_id VARCHAR(120) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(outbox_id,tenant_id) REFERENCES finance.posting_outbox(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,outbox_id,attempt_number,outcome),
 UNIQUE(id,tenant_id)
);
CREATE INDEX finance_posting_outbox_attempts_recent_idx ON finance.posting_outbox_attempts(tenant_id,outbox_id,created_at DESC);
CREATE FUNCTION finance.guard_posting_outbox_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='completed' AND NEW.status<>'completed' THEN
  RAISE EXCEPTION 'FINANCE_POSTING_OUTBOX_COMPLETED_TERMINAL';
 END IF;
 IF OLD.status='dead_letter' AND NEW.status NOT IN ('dead_letter','pending') THEN
  RAISE EXCEPTION 'FINANCE_POSTING_OUTBOX_INVALID_DEAD_LETTER_TRANSITION';
 END IF;
 IF OLD.status='pending' AND NEW.status NOT IN ('pending','processing') THEN
  RAISE EXCEPTION 'FINANCE_POSTING_OUTBOX_INVALID_PENDING_TRANSITION';
 END IF;
 IF OLD.status='processing' AND NEW.status NOT IN ('processing','pending','completed','dead_letter') THEN
  RAISE EXCEPTION 'FINANCE_POSTING_OUTBOX_INVALID_PROCESSING_TRANSITION';
 END IF;
 IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.store_id IS DISTINCT FROM OLD.store_id
  OR NEW.source_type IS DISTINCT FROM OLD.source_type OR NEW.source_id IS DISTINCT FROM OLD.source_id
  OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
  OR NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint
  OR NEW.payload IS DISTINCT FROM OLD.payload OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'FINANCE_POSTING_OUTBOX_IDENTITY_IMMUTABLE';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER finance_posting_outbox_identity_guard BEFORE UPDATE ON finance.posting_outbox
 FOR EACH ROW EXECUTE FUNCTION finance.guard_posting_outbox_identity();
CREATE FUNCTION finance.reject_posting_outbox_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'FINANCE_POSTING_OUTBOX_DELETE_FORBIDDEN'; END;
$$;
CREATE TRIGGER finance_posting_outbox_no_delete BEFORE DELETE ON finance.posting_outbox
 FOR EACH ROW EXECUTE FUNCTION finance.reject_posting_outbox_delete();
CREATE FUNCTION finance.reject_posting_outbox_attempt_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'FINANCE_POSTING_OUTBOX_ATTEMPTS_APPEND_ONLY'; END;
$$;
CREATE TRIGGER finance_posting_outbox_attempts_append_only BEFORE UPDATE OR DELETE ON finance.posting_outbox_attempts
 FOR EACH ROW EXECUTE FUNCTION finance.reject_posting_outbox_attempt_mutation();
ALTER TABLE finance.posting_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.posting_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_posting_outbox_tenant_policy ON finance.posting_outbox
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.posting_outbox_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.posting_outbox_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_posting_outbox_attempts_tenant_policy ON finance.posting_outbox_attempts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

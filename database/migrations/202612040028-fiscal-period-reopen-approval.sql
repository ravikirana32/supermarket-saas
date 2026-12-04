BEGIN;
CREATE TABLE finance.fiscal_period_reopen_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 period_id UUID NOT NULL,
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 reason VARCHAR(500) NOT NULL CHECK(length(trim(reason))>=5),
 idempotency_key VARCHAR(160) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 review_reason VARCHAR(500),
 reviewed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(period_id,tenant_id) REFERENCES finance.fiscal_periods(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id),
 CHECK((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(reviewed_by IS NULL OR reviewed_by<>requested_by)
);
CREATE UNIQUE INDEX finance_one_pending_period_reopen_request ON finance.fiscal_period_reopen_requests(tenant_id,period_id) WHERE status='pending';
CREATE TABLE finance.fiscal_period_reopen_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 request_id UUID NOT NULL,
 event_type VARCHAR(12) NOT NULL CHECK(event_type IN ('requested','approved','rejected')),
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reason VARCHAR(500) NOT NULL CHECK(length(trim(reason))>=5),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,tenant_id) REFERENCES finance.fiscal_period_reopen_requests(id,tenant_id) ON DELETE RESTRICT
);
CREATE FUNCTION finance.reject_fiscal_period_reopen_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'FISCAL_PERIOD_REOPEN_EVENTS_ARE_APPEND_ONLY'; END $$;
CREATE TRIGGER fiscal_period_reopen_events_append_only BEFORE UPDATE OR DELETE ON finance.fiscal_period_reopen_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_fiscal_period_reopen_event_mutation();
ALTER TABLE finance.fiscal_period_reopen_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.fiscal_period_reopen_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY fiscal_period_reopen_requests_tenant_policy ON finance.fiscal_period_reopen_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.fiscal_period_reopen_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.fiscal_period_reopen_events FORCE ROW LEVEL SECURITY;
CREATE POLICY fiscal_period_reopen_events_tenant_policy ON finance.fiscal_period_reopen_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

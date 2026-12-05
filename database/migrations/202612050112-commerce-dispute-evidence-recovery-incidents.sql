BEGIN;
CREATE TABLE commerce.commerce_worker_failure_incidents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 worker_key VARCHAR(160) NOT NULL,
 failure_scope VARCHAR(40) NOT NULL CHECK (failure_scope IN ('tenant','tenant_enumeration')),
 failure_code VARCHAR(120) NOT NULL,
 failure_class VARCHAR(40) NOT NULL,
 severity VARCHAR(16) NOT NULL CHECK (severity IN ('info','warning','critical')),
 action_required BOOLEAN NOT NULL DEFAULT FALSE,
 status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved')),
 first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 occurrences BIGINT NOT NULL DEFAULT 1 CHECK (occurrences > 0),
 last_poll_id UUID NOT NULL,
 last_error_summary VARCHAR(200),
 acknowledged_at TIMESTAMPTZ,
 acknowledged_by VARCHAR(160),
 resolved_at TIMESTAMPTZ,
 resolved_by VARCHAR(160),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT commerce_worker_failure_incidents_identity_unique UNIQUE(worker_key,failure_scope,failure_code),
 CONSTRAINT commerce_worker_failure_incidents_ack_pair_check CHECK ((acknowledged_at IS NULL)=(acknowledged_by IS NULL)),
 CONSTRAINT commerce_worker_failure_incidents_resolution_pair_check CHECK ((resolved_at IS NULL)=(resolved_by IS NULL))
);
CREATE INDEX commerce_worker_failure_incidents_active_idx ON commerce.commerce_worker_failure_incidents(status,severity,last_seen_at DESC) WHERE status IN ('open','acknowledged');
CREATE INDEX commerce_worker_failure_incidents_actionable_idx ON commerce.commerce_worker_failure_incidents(last_seen_at DESC) WHERE action_required=TRUE AND status IN ('open','acknowledged');
COMMIT;

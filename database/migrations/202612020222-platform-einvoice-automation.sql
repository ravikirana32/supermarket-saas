BEGIN;
ALTER TABLE platform.subscription_einvoice_submissions
 ADD COLUMN submit_attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(submit_attempt_count>=0),
 ADD COLUMN submit_next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN submit_locked_at TIMESTAMPTZ,
 ADD COLUMN submit_last_error_code VARCHAR(120),
 ADD COLUMN cancel_status VARCHAR(20) CHECK(cancel_status IN ('pending','failed','cancelled')),
 ADD COLUMN cancel_reason VARCHAR(500),
 ADD COLUMN cancel_idempotency_key VARCHAR(180) UNIQUE,
 ADD COLUMN cancel_requested_by UUID REFERENCES identity.users(id),
 ADD COLUMN cancel_requested_at TIMESTAMPTZ,
 ADD COLUMN cancelled_at TIMESTAMPTZ,
 ADD COLUMN cancel_reference VARCHAR(180),
 ADD COLUMN cancel_attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(cancel_attempt_count>=0),
 ADD COLUMN cancel_next_attempt_at TIMESTAMPTZ,
 ADD COLUMN cancel_locked_at TIMESTAMPTZ,
 ADD COLUMN cancel_last_error_code VARCHAR(120);
CREATE INDEX subscription_einvoice_submit_worker_idx ON platform.subscription_einvoice_submissions(submit_next_attempt_at,created_at) WHERE status='pending';
CREATE INDEX subscription_einvoice_cancel_worker_idx ON platform.subscription_einvoice_submissions(cancel_next_attempt_at,created_at) WHERE status='submitted' AND cancel_status='pending';
CREATE TABLE platform.subscription_einvoice_attempts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),submission_id UUID NOT NULL REFERENCES platform.subscription_einvoice_submissions(id) ON DELETE RESTRICT,
 provider_code VARCHAR(60) NOT NULL,operation VARCHAR(16) NOT NULL CHECK(operation IN ('submit','cancel')),
 attempt_number INTEGER NOT NULL CHECK(attempt_number>0),status VARCHAR(16) NOT NULL CHECK(status IN ('requesting','succeeded','retrying','failed')),
 request_hash CHAR(64) NOT NULL,http_status INTEGER,error_code VARCHAR(120),started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ,UNIQUE(submission_id,operation,attempt_number)
);
CREATE INDEX subscription_einvoice_attempt_history_idx ON platform.subscription_einvoice_attempts(submission_id,started_at DESC);
COMMIT;

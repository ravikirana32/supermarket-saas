BEGIN;
ALTER TABLE commerce.order_disputes ADD COLUMN provider_poll_attempts INTEGER NOT NULL DEFAULT 0 CHECK(provider_poll_attempts>=0), ADD COLUMN last_provider_poll_at TIMESTAMPTZ, ADD COLUMN next_provider_poll_at TIMESTAMPTZ, ADD COLUMN provider_poll_error VARCHAR(300), ADD COLUMN provider_poll_lease_token UUID, ADD COLUMN provider_poll_lease_expires_at TIMESTAMPTZ;
CREATE INDEX order_disputes_provider_poll_due_idx ON commerce.order_disputes(tenant_id,next_provider_poll_at,provider_poll_lease_expires_at,opened_at) WHERE status IN ('open','evidence_submitted');
COMMIT;

BEGIN;

-- Retain one-way hashes for every refresh-token generation so reuse of an
-- already-rotated token can revoke the associated session family.
CREATE TABLE IF NOT EXISTS identity.session_refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES identity.user_sessions(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  consumed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS session_refresh_tokens_session_id_idx
  ON identity.session_refresh_tokens(session_id);
CREATE INDEX IF NOT EXISTS session_refresh_tokens_expiry_idx
  ON identity.session_refresh_tokens(expires_at);

COMMIT;

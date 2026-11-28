BEGIN;
CREATE TABLE identity.user_mfa (
  user_id uuid PRIMARY KEY REFERENCES identity.users(id) ON DELETE CASCADE,
  secret_ciphertext text NOT NULL,
  enabled_at timestamptz NULL,
  pending_created_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_mfa_state_ck CHECK ((enabled_at IS NULL) OR (pending_created_at IS NULL))
);
CREATE TABLE identity.mfa_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  code_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mfa_recovery_user_hash_uq UNIQUE(user_id, code_hash)
);
CREATE INDEX mfa_recovery_user_idx ON identity.mfa_recovery_codes(user_id);
COMMIT;

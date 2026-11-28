BEGIN;
CREATE TABLE IF NOT EXISTS public.evidence_provider_credential_rotations (
  rotation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text NOT NULL REFERENCES public.evidence_provider_governance(provider_code),
  credential_version integer NOT NULL CHECK (credential_version > 0),
  previous_reference_fingerprint char(64) NOT NULL,
  next_reference_fingerprint char(64) NOT NULL,
  actor_id text NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_code, credential_version),
  CHECK (previous_reference_fingerprint <> next_reference_fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_evidence_provider_rotation_history
 ON public.evidence_provider_credential_rotations(provider_code, confirmed_at DESC);
INSERT INTO identity.permissions(code,description) VALUES
 ('platform.evidence_provider.governance.read','Read evidence provider governance and audit history'),
 ('platform.evidence_provider.governance.manage','Submit provider dossier and record sandbox certification'),
 ('platform.evidence_provider.governance.approve','Approve or reject provider production governance'),
 ('platform.evidence_provider.governance.revoke','Revoke evidence provider production governance')
ON CONFLICT(code) DO NOTHING;
-- Only the dedicated security/operations platform roles receive write permissions.
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code IN ('platform_security','platform_operations')
  AND p.code IN ('platform.evidence_provider.governance.read',
    'platform.evidence_provider.governance.manage',
    'platform.evidence_provider.governance.approve',
    'platform.evidence_provider.governance.revoke')
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

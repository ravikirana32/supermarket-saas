BEGIN;
CREATE TABLE IF NOT EXISTS public.evidence_provider_governance (
  provider_code text PRIMARY KEY CHECK (provider_code ~ '^[a-z][a-z0-9_-]{1,63}$'),
  state text NOT NULL CHECK (state IN ('unregistered','submitted','sandbox_certified','security_review','production_approved','rejected','revoked')),
  dossier jsonb NOT NULL DEFAULT '{}'::jsonb,
  sandbox_certificate_digest char(64),
  credential_reference text,
  credential_version integer NOT NULL DEFAULT 0 CHECK (credential_version >= 0),
  production_revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);
CREATE TABLE IF NOT EXISTS public.evidence_provider_approvals (
  approval_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text NOT NULL REFERENCES public.evidence_provider_governance(provider_code),
  actor_id text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('platform_security','platform_operations')),
  decision text NOT NULL CHECK (decision IN ('approve','reject')),
  note text NOT NULL DEFAULT '',
  credential_version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_code, actor_id, credential_version),
  UNIQUE(provider_code, actor_role, credential_version)
);
CREATE TABLE IF NOT EXISTS public.evidence_provider_governance_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text NOT NULL REFERENCES public.evidence_provider_governance(provider_code),
  sequence_no bigint NOT NULL,
  event_type text NOT NULL,
  actor_id text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('platform_security','platform_operations')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  previous_hash char(64),
  event_hash char(64) NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_code, sequence_no),
  UNIQUE(provider_code, event_hash)
);
CREATE INDEX IF NOT EXISTS idx_evidence_provider_governance_state ON public.evidence_provider_governance(state, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_provider_events_provider_time ON public.evidence_provider_governance_events(provider_code, occurred_at DESC);
CREATE OR REPLACE FUNCTION public.prevent_evidence_provider_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EVIDENCE_PROVIDER_AUDIT_APPEND_ONLY'; END;
$$;
DROP TRIGGER IF EXISTS trg_evidence_provider_events_immutable ON public.evidence_provider_governance_events;
CREATE TRIGGER trg_evidence_provider_events_immutable
BEFORE UPDATE OR DELETE ON public.evidence_provider_governance_events
FOR EACH ROW EXECUTE FUNCTION public.prevent_evidence_provider_event_mutation();
COMMIT;

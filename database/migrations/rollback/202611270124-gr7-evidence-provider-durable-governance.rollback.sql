BEGIN;
DROP TRIGGER IF EXISTS trg_evidence_provider_events_immutable ON public.evidence_provider_governance_events;
DROP FUNCTION IF EXISTS public.prevent_evidence_provider_event_mutation();
DROP TABLE IF EXISTS public.evidence_provider_governance_events;
DROP TABLE IF EXISTS public.evidence_provider_approvals;
DROP TABLE IF EXISTS public.evidence_provider_governance;
COMMIT;

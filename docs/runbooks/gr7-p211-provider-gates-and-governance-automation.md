# P211 Runbook — Provider Gates and Governance Automation

1. Apply `202611280133-gr7-p211-provider-gates-and-automation.sql` after P210.
2. Assign `platform.evidence_audit.provider.operate` only to approved platform security/operations roles.
3. Start the isolated worker from backend/api using `pnpm governance:p211-worker`; set the required enable flag and conservative poll/batch values.
4. Configure an HTTPS webhook and secret-manager token if escalation delivery is required. Without it, notices remain pending.
5. Construct the P208 evidence-object client and wrap it with `createGovernedEvidenceObjectProviderClient`; its authorization callback must call the P211 repository with authenticated tenant, actor, provider, action and optional grant ID.
6. Verify emergency-disabled providers are denied before network I/O. Verify break-glass only permits its exact tenant/provider/action and appends ACCESS_ASSERTED.
7. Verify expired emergency controls/grants become EXPIRED and append events; never delete history.
8. Verify SLA notices enqueue once per incident/stage/deadline and webhook receipts/failures persist.
9. Inspect exhausted retries and remediate through approved incident procedures; never mark failed delivery as delivered.

Production gate: migration/RLS, complete provider-wrapper coverage, real webhook delivery, worker overlap/restart and security approval must pass before production enablement.

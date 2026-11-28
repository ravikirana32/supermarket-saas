# P54 — GR7-11: Provider evidence submission reconciliation

## Delivered
- Added a tenant-scoped, MFA-protected endpoint to reconcile a provider evidence submission by querying its provider status endpoint.
- Supports provider status responses: `accepted`, `rejected`, `pending`, and `not_found`.
- Accepted transitions the submission to `submitted` and moves an open dispute to `evidence_submitted`.
- Rejected transitions to `failed`; pending transitions to `provider_processing`; not_found remains `outcome_unknown`.
- Provider submission identity is checked against the persisted provider submission ID.
- Ambiguous outcomes are reconciled by lookup only; P54 never blindly resends an evidence submission.
- Added append-only provider status reconciliation events and an index for pending reconciliation records.
- Added permission `billing.refund.dispute.evidence.submission.reconcile`.

## Provider adapter contract
The configured provider base URL must expose:
`GET /disputes/{providerDisputeId}/evidence-submissions/{providerSubmissionId}`
with bearer authentication and a JSON response containing `status` equal to `accepted`, `rejected`, `pending`, or `not_found`. If `submissionId` is returned, it must match the persisted provider submission reference.

## API
`POST /billing/refund-disputes/:disputeId/evidence/submissions/:submissionId/reconcile`
requires recent MFA, reconciliation permission and an operator note of at least eight characters.

## Safety
- A status lookup never resends evidence.
- Provider identity mismatch fails closed.
- Unknown/not-found remains ambiguous and requires operator/provider follow-up.
- No refund, tender, balance or accounting journal is modified by this workflow.

## Validation boundary
TypeScript transpilation and static checks are recorded in P54 verification. PostgreSQL migration execution, RLS runtime, provider sandbox tests and full E2E remain outstanding.

## Gap status
GAP-102 remains PARTIAL pending provider-native adapter certification, evidence storage deployment verification and complete runtime acceptance. No gap is promoted to RESOLVED in P54.

# P521 — Commerce chargeback provider evidence reconciliation

## Delivered
- Added read-only provider status reconciliation for pending/unknown commerce chargeback evidence submissions.
- Reconciliation is bound to the exact tenant, store, provider dispute and provider submission ID and uses the configured provider adapter through P212 provider-operation governance.
- Accepted/rejected/pending/unknown outcomes are persisted with append-only event history. Provider acceptance advances an open dispute to evidence_submitted.
- Submissions without a provider submission reference are held for manual review; no blind resend is offered.
- Superadmin exposes reconciliation only for pending/unknown submissions with a provider reference; endpoint requires recent MFA.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, API/build/browser and provider sandbox acceptance remain owner-deferred.
- GAP-139 remains PARTIAL; provider certification is not claimed.

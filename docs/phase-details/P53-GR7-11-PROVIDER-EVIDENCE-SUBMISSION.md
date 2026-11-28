# P53 — GR7-11 provider evidence submission

## Delivered
- `POST /billing/refund-disputes/:disputeId/evidence/submit` submits the complete stored evidence set to a configured provider adapter.
- `GET /billing/refund-disputes/:disputeId/evidence/submissions` returns durable submission history.
- Evidence download URLs are requested from the configured storage gateway, are HTTPS, must use the configured storage hostname and expire within ten minutes (requested TTL: five minutes).
- Provider requests include a stable idempotency key derived from tenant, dispute and evidence-set fingerprint.
- Submission records track `submitting`, `submitted`, `failed` and `outcome_unknown`; provider acceptance requires a non-empty provider submission ID.
- An accepted submission moves an open dispute to `evidence_submitted` and appends both dispute and submission audit events.
- Ambiguous outcomes are not automatically resent. Existing provider reconciliation is required before further action.
- Added migration `202611250069-gr07-dispute-evidence-submissions.sql` with tenant-forced RLS, unique evidence-set identity and append-only submission events.

## Adapter contract
`REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_JSON` maps each `provider_code` to `{ baseUrl, apiToken }`. The configured endpoint is `POST /disputes/{providerDisputeId}/evidence-submissions`; it must honor `Idempotency-Key` and return `{ submissionId }` on acceptance. The storage gateway must implement `POST /objects/presign-download` and return `{ url, expiresAt }`. These are normalized integration contracts, not proof of compatibility with every provider's native API.

## Security and boundaries
- Provider and storage endpoints must use HTTPS (localhost is allowed only in development). Redirects are rejected and requests have bounded timeouts/response sizes.
- Only short-lived storage URLs are sent to the provider; raw evidence bytes and storage credentials are not sent.
- Provider 5xx/timeout/ambiguous outcomes are recorded as `outcome_unknown`; blind retries are blocked.
- No refund, tender or journal is changed.

## Gap status
GAP-102 remains PARTIAL pending provider-specific adapter certification, deployed storage/provider configuration and PostgreSQL/RLS/concurrency/API/E2E runtime acceptance. No gap is promoted in P53.

## Validation limitations
TypeScript transpilation and source-level checks only. Full semantic typecheck, Vitest, PostgreSQL migration/RLS/rollback/concurrency, live storage/provider and end-to-end tests were not run.

## P79 contract clarification
The adapter response contract is now strict: a successful HTTP response is not sufficient to mark evidence submitted. It must include a valid `submissionId` and an explicit normalized accepted status. Default accepted aliases are `accepted` and `submitted`; pending aliases are `pending`, `processing` and `in_progress`; rejected aliases are `rejected`, `declined` and `failed`; not-found aliases are `not_found` and `missing`. Per-provider aliases can override these lists. Unknown statuses remain ambiguous. The response must be a bounded JSON object (16 KiB maximum) with a JSON media type. Reconciliation uses the same provider-specific normalization with an 8 KiB response ceiling.

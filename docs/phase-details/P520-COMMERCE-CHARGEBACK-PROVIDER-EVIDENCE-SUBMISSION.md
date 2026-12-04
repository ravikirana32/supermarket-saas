# P520 — Commerce chargeback provider evidence submission

## Delivered
- Added durable tenant-scoped provider submission records and append-only outcome events.
- Dispatch uses the configured evidence adapter and P212 governed outbound provider operation.
- Submission requires P519's evidence readiness matrix and an unexpired provider deadline.
- Payload-bound idempotency prevents changed-payload replay; unknown outcomes are persisted and not blindly resubmitted.
- Accepted/rejected/pending/unknown responses are retained; provider acceptance advances the commerce dispute to evidence_submitted.
- Added MFA-protected Store Admin API and Superadmin submission/history controls.

## Validation
- Focused source contract authored, not executed.
- Migration/RLS, PostgreSQL, API/build/browser and provider sandbox acceptance remain owner-deferred.
- GAP-139 remains PARTIAL; provider certification is not claimed.

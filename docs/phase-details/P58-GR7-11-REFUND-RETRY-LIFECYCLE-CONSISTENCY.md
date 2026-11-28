# P58 — GR7-11 refund retry lifecycle consistency

## Scope
Prevent a previously failed refund retry from being requeued or dispatched after its child refund intent has already reached a terminal state. Keep the change within GAP-102.

## Changes
- Added a pure retry requeue contract: only a `dispatch_failed` retry job whose linked child refund intent is still `pending` can be requeued. Ambiguous (`outcome_unknown`), submitted, cancelled, and non-pending refund intents cannot be requeued through this path.
- Hardened the MFA/operator requeue service. It resolves the linked child refund intent, locks that refund intent before locking the retry job (matching the refund callback lock order), re-reads the authoritative status under lock, and rejects requeue if the intent is no longer pending.
- Hardened the dispatch worker claim transaction. Ready jobs whose linked refund intent is no longer pending are moved to `cancelled` with a durable append-only `retry_cancelled_non_pending_intent` event. The worker's claim query now selects only pending child refund intents, so it cannot send a provider refund request for an already confirmed/failed intent.
- Added contract tests for valid requeue and rejection of confirmed, failed, ambiguous, and submitted states.

## Validation
- Node TypeScript syntax checks passed for the changed service, contract, contract test, and worker files.
- Runtime contract probe passed 6 assertions.
- Static integration checks confirmed the requeue path locks and rechecks the child refund intent before job mutation, and the worker cancels non-pending ready jobs and filters its dispatch claim to pending intents.
- Vitest was not run because project dependencies are not installed in the extracted cumulative archive.
- PostgreSQL migration/RLS/locking behavior and live provider/API end-to-end execution were not run in this environment.

## Gap status
GAP-102 remains PARTIAL. This phase closes an application-side retry safety hole but does not certify provider-specific contracts or runtime transaction behavior. No gap status/count promotion.

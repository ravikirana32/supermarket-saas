# P63 — GR-07 refund callback provider-reference integrity

## Scope
Harden authenticated provider refund confirmation/failure callbacks against out-of-order or conflicting provider-reference evidence on the authoritative refund intent.

## Changes
- Both refund callback handlers now select and lock the refund intent's existing `provider_reference` together with its status/provider identity.
- A callback carrying a different non-empty provider reference is rejected with `REFUND_INTENT_PROVIDER_REFERENCE_CONFLICT` before any refund event, status, journal or retry-job mutation.
- Confirmation/failure updates use `COALESCE(provider_reference, :reference)` so an absent callback reference cannot erase a previously bound reference.
- Existing callback event identity/replay checks, pending-only state transitions, transaction boundaries, journal posting and retry-job synchronization remain authoritative.
- Added contract coverage for preserving an existing reference when a callback omits a reference.

## Safety properties
- A conflicting reference cannot replace the refund intent's original provider evidence.
- A callback failure/confirmation cannot regress a terminal refund state; existing pending-only guards remain in place.
- Exact callback replays continue through the existing idempotent event path; retry-job reference conflicts still fail the enclosing transaction.
- No provider request is issued by callback processing and no settlement is fabricated.

## Validation
- Node TypeScript syntax check: PASS for the changed service and contract test.
- Static integration assertions: PASS (locked reference read in both handlers, conflict checks before mutation, COALESCE persistence in both handlers, pending-only guards, transactional journal/retry synchronization retained).
- Vitest not run because project dependencies are not installed in this environment.
- PostgreSQL/RLS/rollback/concurrency, provider sandbox and live API/E2E tests not run.

## Gap disposition
GAP-102 remains PARTIAL. Provider-specific SDK/contract certification, deployed provider and storage integration, and live database/provider/API end-to-end acceptance remain outstanding. Register counts are unchanged.

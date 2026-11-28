# P75 — GR-07 / GAP-102 provider capability and status conformance

## Objective
Make provider capabilities and provider-specific status vocabulary explicit while preserving a strict normalized refund lifecycle and stable idempotency identity.

## Implementation
- `refund-provider-conformance.ts` defines validated capability profiles for dispatch and status lookup.
- Provider aliases are normalized by trimming and lowercasing. Aliases must map to one of the four canonical statuses; duplicate normalized aliases, reserved keys, control characters, malformed names and empty status lookup maps are rejected.
- Unknown or future provider status values normalize to `unknown`, never to `accepted` or `rejected` by inference.
- Dispatch and reconciliation share `validateRefundProviderIdempotencyIdentity`; dispatch sends the exact key in the `idempotency-key` header and reconciliation sends the same exact key as the status lookup query parameter.
- The generic profile maps only explicitly listed aliases. An accepted result continues to require a bounded provider reference. Provider lookup remains read-only and does not post or confirm a refund journal.

## Reusable fixtures
The adapter test suite includes deterministic fixtures for accepted, rejected, processing, not-found, unknown future and non-string statuses, plus malformed profiles, duplicate normalized aliases and invalid idempotency identity.

## Limitations
- The generic profile is a contract baseline, not a certified mapping for any named provider.
- Provider-specific aliases must be added only from that provider's documented contract and verified against its sandbox.
- No live provider credentials, provider SDK, database migration or deployment configuration was added.

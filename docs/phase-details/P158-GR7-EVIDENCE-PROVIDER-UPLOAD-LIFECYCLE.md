# P158 — GR-07 Evidence Provider Upload & Complete Sandbox Lifecycle

Date: 2026-11-27

## Objective
Complete the provider-neutral upload contract in the evidence provider runtime and exercise upload, remote retrieval integrity, and governed deletion through one isolated sandbox certification flow.

## Delivered
- Added `upload` to provider adapter contract and runtime capability metadata.
- Validates object key, non-empty Buffer, maximum 25 MiB payload and bounded content type.
- Copies upload bytes before handing them to adapter; uses existing bounded timeout/retry policy.
- Requires provider upload confirmation for the exact requested object key and exact byte count.
- Fake adapter supports upload for tests only.
- Added P158 end-to-end sandbox lifecycle harness: health, upload, retrieval SHA-256 and exact size, first deletion and repeated idempotent deletion.
- Added contract probe, source verifier, package scripts and release-preflight gate.

## Safety boundary
The harness requires explicit sandbox mode and a `certification/p158/.../` namespace. The only exercised adapter is the in-memory fake. No actual provider SDK/API, secret manager, network upload, retrieval or deletion is implemented or claimed. Production remains disabled pending provider selection and review.

## Validation
See `P158-VERIFICATION-REPORT.md`. Source and fake-adapter checks do not replace live provider, PostgreSQL, API, MFA/RBAC or browser acceptance.

## Gap accounting
No status promotion. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL.

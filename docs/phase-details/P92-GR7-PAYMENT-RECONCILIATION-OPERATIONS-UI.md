# P92 — GR-07 Payment Reconciliation Operations UI

## Scope
Deliver an operator-facing reconciliation queue in the POS desktop app using the existing tenant-authenticated billing APIs.

## Delivered
- Added provider-capture and partial-payment recovery queues to the POS desktop UI.
- Added open/resolved/rejected/all filters and refresh behavior.
- Provider capture rows now expose bill number/status, tender status, amount/currency, provider event/reference, latest normalized provider status snapshot, check time, attempt count and last adapter error code.
- Partial-payment recovery rows expose bill number/status, store, currency, total, paid amount, balance, reason and age.
- Added audited resolve/reject actions for provider-capture cases and audited resolve/reject/resume actions for partial-payment recovery cases.
- Added case-specific and latest-100 append-only audit history views.
- API list queries enrich the existing tenant-scoped data; they do not expose raw provider payloads or secrets.
- All state-changing operations continue to use existing backend permission checks and recent-MFA middleware.

## Safety
- UI actions do not directly change payment, stock, or ledger state. The backend remains authoritative.
- Reservation resume is only invoked through the existing MFA-gated server action, which validates recovery eligibility and renews reservations transactionally.
- Resolution notes are required; provider resolution may include an optional external reference.
- Audit history is read from the P91 append-only tenant-scoped event table.

## Validation performed
- P92 source-contract probe: 11/11 PASS.
- Changed TypeScript/TSX syntax transpilation: PASS.
- Root/API package JSON parse: PASS.
- Cumulative ZIP CRC, baseline retention and manifests: PASS.

## Deferred to final local validation
- Dependency-backed API and Electron renderer typechecks/builds.
- PostgreSQL migration/RLS and provider snapshot query execution.
- Role/permission/MFA UI integration, browser/Electron interaction and mobile/device acceptance.
- Concurrent operator decisions, audit rollback and complete POS/finance E2E.

## Gap status
GAP-095 and GAP-108 remain PARTIAL. The operator UI is source-delivered, but PostgreSQL, provider sandbox and end-to-end financial acceptance are still outstanding. No gap promotion is claimed. Register totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

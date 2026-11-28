# P93 — GR-07 Payment Reconciliation Decision Guardrails

**Baseline:** P92 cumulative release  
**Workstream:** GR-07 / GAP-095 / GAP-108

## Delivered
- Provider-capture operator resolution now locks the case, tender and bill, then locks and reads the latest tenant/tender provider-status snapshot in the same transaction.
- Resolution is rejected unless the tender/provider identity and case/tender amount and currency match, the tender is not already financially confirmed, and provider evidence is a terminal `failed` or `not_found` result. Any supplied provider reference/event ID must exactly match the case identity.
- Partial-payment recovery cases cannot be manually resolved/rejected while the bill remains `pending_payment`, any tender remains pending, or any bill stock reservation remains active. The existing reservation-resume transaction remains the supported route for eligible still-pending bills.
- Each accepted operator decision appends a sanitized structured evidence snapshot to the existing immutable audit event in the same transaction as the case transition. Raw provider payloads, credentials and secrets are not recorded.
- Audit-history API and POS desktop UI expose the validated evidence snapshot for operator review.
- Added migration `202611260078-gr07-payment-reconciliation-resolution-evidence.sql`, contract tests/probes, package scripts and updated roadmap/gap history.

## Safety
- P93 does not post tenders, post bills, issue stock, release reservations or write finance journals during manual resolution.
- Provider `confirmed`, `processing`, `unknown`, missing, or identity-conflicting snapshots cannot be manually closed through this route. Such cases remain open for authoritative callback convergence or further investigation.
- Partial-payment recovery remains open until the bill has left the pending-payment state and all tenders and reservation holds are terminal.
- Existing tenant transaction, permission and recent-MFA protections remain in place.

## Validation performed
- P93 pure contract probe: 14/14 PASS.
- P93 source-contract verification: recorded in `P93-VERIFICATION-REPORT.md`.
- P92 UI, P91 audit, P90 convergence, P89 provider status and P88 expiry-alert regression probes rerun where available.
- TypeScript syntax/transpilation, package JSON parsing, migration static checks, archive CRC and SHA-256 verification performed as recorded in the verification report.

## Deferred to final local/deployed validation
- PostgreSQL execution of migration 078 and all earlier migrations.
- Forced-RLS/cross-tenant checks, transaction rollback, concurrent operator decisions and database-level append-only evidence immutability.
- Dependency-backed API/Electron builds, MFA integration, browser/Electron UI integration and full POS/stock/finance E2E.
- Provider sandbox certification and real notification delivery.

## Gap status
GAP-095 and GAP-108 remain PARTIAL. No status promotion is claimed. Register totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

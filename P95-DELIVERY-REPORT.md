# P95 Delivery Report — GR-07 Late Capture Refund Liability

**Baseline:** P94 cumulative release  
**Phase:** P95  
**Workstream:** GR-07 / GAP-108

## Delivered
- Added `shouldCreateLateCaptureRecovery` eligibility contract. A liability is recorded only for an authenticated callback, a pending or previously failed tender, exact amount/currency equality, no provider-status conflict and no valid stock reservation.
- Authenticated callback handling now records late captures against cancelled/closed bills and expired reservations in `billing.payment_capture_recovery_obligations`.
- Added idempotency on tenant/reconciliation-case and provider event identity, plus composite tenant foreign keys.
- Added forced tenant RLS to the obligation table.
- Added permission-protected `GET /billing/payment-capture-recovery-obligations` API.
- POS desktop now displays late-capture refund obligations with bill/tender state, amount, provider event/reference and an explicit non-settlement warning.
- Added migration 079, pure contract tests, dependency-free probes, package scripts, phase documentation and updated master gap history/phase tracker.

## Financial safety boundary
- A late capture does not confirm the tender, post the bill, issue inventory, or create a POS sales journal.
- Provider snapshot conflicts and event identity conflicts remain in reconciliation and do not create a refund liability automatically.
- The new record represents a refund due, not a refund dispatch or refund confirmation. The existing refund-intent model is adjustment-linked; it is not repurposed for an unrelated late capture.

## Validation performed
- Late capture recovery contract probe: 9/9 PASS.
- P95 source verification: 8/8 PASS.
- TypeScript syntax/transpilation: 4/4 changed TS/TSX files PASS.
- Root/API package JSON parse: PASS.
- ZIP CRC, baseline retention and internal SHA manifests: verified after packaging.

## Deferred to final local/deployed validation
- Apply migration 079 against PostgreSQL and verify forced RLS/cross-tenant isolation.
- Verify signed provider callback, replay/idempotency, failed-tender late capture and reservation-expiry concurrency against a live database/provider sandbox.
- Implement and validate governed refund dispatch and signed refund confirmation for these obligations.
- Full POS/inventory/finance/customer E2E and dependency-backed builds/typechecks.

## Gap status
GAP-108 remains PARTIAL. No gap status promotion. Global totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## Cumulative archive verification
- Archive: `supermarket-saas-P95-GR7-cumulative.zip`
- Compressed size: 1.337 MB (1.275 MiB)
- Archive entries: 722 (714/714 P94 baseline paths retained; 8 new P95 files)
- Root SHA manifest: 720/720 entries
- GR-07 SHA manifest: 586/586 entries
- ZIP CRC and external SHA-256: verified after final packaging.

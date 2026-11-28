# P96 Delivery Report — GR-07 Late-Capture Refund Dispatch

**Baseline:** P95 cumulative release  
**Phase:** P96  
**Workstream:** GR-07 / GAP-108

## Delivered
- Added `billing.late_capture_refund_dispatches`, one dispatch lifecycle per P95 refund-liability obligation, with deterministic idempotency key, bounded attempt counter, lease, normalized state and provider reference.
- Added `billing.late_capture_refund_dispatch_events` with append-only enforcement and forced tenant RLS on both new tables.
- Added `late-capture-refund-dispatch-worker.ts`, reusing the existing provider refund adapter and `REFUND_PROVIDER_ADAPTERS_JSON` configuration.
- The worker creates missing dispatch rows for existing and new obligations, claims work with `FOR UPDATE SKIP LOCKED`, and only claims providers configured for dispatch.
- Provider acceptance becomes `submitted`, not `confirmed`; explicit rejection becomes `rejected`; ambiguous outcomes and expired worker leases become `outcome_unknown`.
- Previously attempted/ambiguous/rejected dispatches are not automatically resent. The stable obligation-scoped idempotency key is retained for future governed recovery.
- Late-capture obligation API projection now exposes dispatch status, attempt count, provider refund reference, safe error code and submitted/confirmed timestamps.
- POS desktop recovery cards display refund dispatch progress and clearly distinguish provider acceptance from signed refund confirmation.
- Added migration 080, deterministic contract and source probes, package scripts, migration notes, phase detail, phase tracker and master gap history.

## Financial and provider safety boundary
- A provider 2xx response means the provider accepted the refund request; it is not proof that funds were returned.
- This phase does not mark the original tender as refunded, close the P95 liability, mutate the bill, issue stock, or post finance journals.
- A provider without configured dispatch capability remains queued; no synthetic rejection is recorded.
- Unknown network outcomes and expired worker leases are not resent automatically because the provider may already have processed the idempotent request.
- Signed provider refund confirmation/failure callback convergence and refund-liability finance accounting remain for P97.

## Validation performed
- P96 late-capture refund dispatch contract probe: 10/10 PASS.
- P96 source verification: 11/11 PASS.
- P95 late-capture contract: 9/9 PASS; P95 source verification: 8/8 PASS.
- P94 settlement journal contract: 8/8 PASS; P94 source verification: 11/11 PASS.
- P93 payment reconciliation guardrails: 14/14 and 13/13 PASS.
- Changed TypeScript/TSX syntax transpilation: 4/4 PASS.
- Root/API package JSON parse: PASS.
- Documentation check: 129 non-empty Markdown files PASS.
- ZIP CRC, baseline path retention and internal SHA manifests verified after packaging.

## Deferred to final local/deployed validation
- Apply migration 080 against PostgreSQL and verify forced RLS, cross-tenant isolation, append-only trigger behavior and transaction rollback.
- Run worker against provider sandbox with dispatch enabled; verify idempotency, timeouts, 4xx/5xx outcomes, lease expiry and reference conflicts.
- Implement and validate signed refund confirmation/failure callbacks and refund-liability finance accounting (P97).
- Full dependency-backed API/POS builds, complete Vitest suite and POS/customer/finance E2E.

## Cumulative archive verification
- Archive: `supermarket-saas-P96-GR7-cumulative.zip`
- Compressed size: 1.349 MB (1.287 MiB)
- Archive entries: 730 (all 722 P95 baseline paths retained; 8 new P96 files)
- Root SHA manifest: 728/728 entries
- GR-07 SHA manifest: 594/594 entries
- ZIP CRC and external SHA-256 verified after final packaging.

## Gap status
GAP-108 remains PARTIAL. No status promotion. Global totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

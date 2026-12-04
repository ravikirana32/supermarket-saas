# P449 — Governed historical HSN/SAC backfill

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added an explicit provenance marker to POS and ecommerce line snapshots: unclassified, catalogue snapshot, or catalogue backfill reviewed.
- New sales line writes now persist catalogue-snapshot provenance when an HSN/SAC code is present.
- Added a tenant/date-bounded preview of historical sale lines with no HSN/SAC snapshot but a currently classified catalogue product. Candidate limit is 1,000; preview sample is bounded.
- Added a maker-checker request workflow: recent MFA and finance journal-manage permission to request and review; requester cannot review own request.
- Approval revalidates that each line is still unclassified and the current product code still equals the proposed code. Any stale/mismatched candidate aborts the transaction; accepted updates are marked as reviewed backfills.
- Added tenant RLS, immutable request items/events and guarded one-way request state transitions.
- Store Admin exposes preview, request creation, pending request list, approve and reject actions.

## Important limitation
The proposed value comes from the current catalogue product. The requesting finance user must explicitly confirm historical applicability for the selected transaction dates. This workflow does not infer past tax treatment, validate HSN/SAC against government catalogues or certify statutory return correctness.

## Validation
- Focused source contract authored: `backend/api/scripts/p449-gst-hsn-backfill-maker-checker-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS/concurrency, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. Historical backfill requires finance review and does not replace code validation, statutory HSN summary requirements, return adjustments, reverse charge or official filing. No count/status promotion.

## Next
P450 — continue GST return data governance and reconciliation.

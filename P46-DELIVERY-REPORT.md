# P46 Delivery Report — GR-07 gap-register integrity audit

## Baseline
- Input: `supermarket-saas-P45-GR7-11-cumulative.zip`
- P45 archive SHA-256: `c1be81b5ade5cda165a438b41c8a4c6bafde933627798c6c4b0ce4cee50c6c9b`
- P46 scope: reconcile the reported resolved-count discrepancy against the retained master register and history. No implementation gap is promoted or downgraded in this phase.

## Findings
The P45 `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md` contains 194 unique GAP rows. Counting the row statuses gives:
- OPEN: 79
- PARTIAL: 82
- RESOLVED: 31
- DEFERRED: 2
- Total: 194
- Outstanding including deferred: 163
- Active OPEN + PARTIAL: 161

The P45 `docs/open-gaps/GAP-REMEDIATION-HISTORY.md` also preserves an older GR5-01 snapshot of 235 unique IDs: 96 OPEN, 98 PARTIAL, 39 RESOLVED and 2 DEFERRED. A later GR7-03 history entry says the retained master was reconciled to 194 IDs and 31 RESOLVED.

This establishes that the historical 39-to-current-31 difference appeared during the earlier register reconciliation (235 to 194 rows), not during P44 or P45. The P45 archive does not contain the removed eight row definitions or an ID-by-ID merge/deletion ledger, so it is not possible to prove whether those rows were duplicates, consolidated IDs, or accidentally omitted. The previously mentioned count of 37 is not supported by a row-level snapshot in the P45 archive either.

No six rows have been reopened by P44/P45. Neither P44 nor P45 changes the 31 RESOLVED rows in the retained master. The current auditable count remains 31 until the missing historical IDs can be recovered from an earlier archive and reconciled individually.

## P46 actions
- Verified every GAP row in the retained master register and recalculated status totals.
- Added this discrepancy analysis to the remediation history and GR-07 plan.
- Preserved all 194 retained rows and their statuses; did not invent missing IDs or promote gaps based on narrative claims.
- Added a requirement to maintain an ID-level transition ledger for future status changes.

## Validation
- Master register row count: 194.
- Status totals: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
- Arithmetic: 79 + 82 + 31 + 2 = 194; 79 + 82 + 2 = 163 outstanding.
- P44/P45 phase history contains no resolved-status promotion or downgrade.
- This phase is a documentation/register-integrity correction only. No application source, database migration or runtime behavior changed.

## Limitations / next action
The eight historical resolved rows absent from the 194-row retained register cannot be reconstructed from P45 alone. If an earlier cumulative archive containing the 235-row register is available, compare GAP IDs against it and record each missing ID as retained, merged (with target ID), or removed with rationale. Until then, 31 is the only count supported by the current retained master rows; 37 and 39 are historical reported snapshots, not current counts.

# P249 Delivery Report — Master Gap Register Reconciliation

- Added deterministic parser for uniquely classified GAP table rows and OPEN/PARTIAL/RESOLVED/DEFERRED totals.
- Detects duplicate status rows, narrative references without a classified status row and stale declared summaries; reports outstanding as OPEN + PARTIAL + DEFERRED.
- Added contract tests for counts, duplicate IDs, unclassified references and stale summaries.
- Audited the current register: 180 uniquely classified rows (72 OPEN, 75 PARTIAL, 31 RESOLVED, 2 DEFERRED), 149 outstanding. 14 additional distinct GAP identifiers appear in narrative references but have no status-table row; they require owner review before the register can be considered complete.

**Verification:** Counts are derived from current Markdown table rows, not the stale historical summary. No gaps are automatically marked resolved.

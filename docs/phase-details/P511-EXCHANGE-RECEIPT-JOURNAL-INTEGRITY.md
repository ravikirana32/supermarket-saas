# P511 — Exchange receipt journal integrity evidence

## Delivered
- Exchange receipt journal entries now include debit total, credit total, line count and a balanced indicator requiring at least two lines.
- Receipt derives expected posted source journals for the exchange return, posted replacement bill and each confirmed refund.
- Missing expected journals and unbalanced journals produce an attention_required integrity status with missing source references and unbalanced journal IDs.
- Diagnostics are read-only and do not post, reverse or repair finance entries.

## Validation
- Focused source regression contract authored, not executed.
- PostgreSQL/RLS/query-plan, API, TypeScript/build and POS/browser/finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for broader exchange price-difference and lifecycle completion.

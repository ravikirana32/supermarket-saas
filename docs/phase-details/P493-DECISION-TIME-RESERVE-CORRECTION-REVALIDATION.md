# P493 — Decision-time correction journal revalidation

## Delivered
- Independent review now locks the resolution request row.
- When approving a corrected disposition, revalidates the referenced journal at decision time.
- Requires same tenant, exact exception release, P486 reclassification source type and balanced debit/credit totals.
- Rejects approval if evidence is missing, unbalanced or cross-tenant/cross-release.

## Validation
- Regression contract extended, not executed.
- PostgreSQL lock/concurrency, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-182 remains PARTIAL.

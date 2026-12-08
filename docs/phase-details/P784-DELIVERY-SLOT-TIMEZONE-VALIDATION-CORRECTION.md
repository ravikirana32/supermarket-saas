# P784 — Delivery checkout slot timezone validation correction

## Delivered
- Corrected the `quoteDelivery` slot lookup to join `store.stores st` using both store and tenant identity before evaluating special-hours and recurring-holiday dates in `st.timezone`.
- Preserved tenant/store filters, future/open slot and remaining-capacity checks, blackout dates, special hours, recurring holiday rules, and preparation/cutoff validation.
- Added a focused source-contract suite and API package script.

## Validation
- Regression source contract authored, not executed.
- PostgreSQL query execution, timezone/DST edge cases, TypeScript/build, API and browser acceptance remain owner-deferred.
- GAP-178 remains PARTIAL; this corrects one concrete slot-quote SQL defect and does not close the wider serviceability gap.

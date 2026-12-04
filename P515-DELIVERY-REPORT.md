# P515 Delivery Report

Delivered value-based partial return refunds. The default paid-return refund amount is now calculated from the exact approved order-line quantities and original line totals. BigInt milli-quantity allocation uses cumulative rounding so separately returned quantities sum exactly to the original line value. Open concurrent return requests on the same line are blocked; supervisor overrides may reduce but never exceed the calculated value. Superadmin displays expected/approved value.

Unit and source contracts authored, not executed. API/build/browser/PostgreSQL and finance acceptance remain owner-deferred. GAP-211 remains PARTIAL for POD integration and full lifecycle convergence.

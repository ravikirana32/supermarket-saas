# P294 — Customer Retention and Reporting

## Delivered
- Added a store-scoped, tenant-isolated retention analytics service and endpoint with a maximum 366-day report window.
- Reports new and repeat customer counts, repeat rate, completed orders, cohort revenue, repeat-customer revenue and orders per customer.
- Produces monthly first-purchase cohort activity with month offsets, active customer counts, order counts and revenue.
- Produces aggregate recency/frequency segments (champions, loyal, new/recent, at-risk and lapsed) from completed, paid ecommerce orders.
- Adds a Store Admin Customer Retention workspace with report period selection, cohort activity and segment tables.
- The API returns no customer names, emails, phone numbers or customer IDs. Only completed, paid ecommerce orders are included; this avoids treating pending COD, failed, cancelled or refunded orders as retained purchases.
- Updates roadmap, phase tracker and master gap register. GAP-239 is resolved at source level; GAP-238 remains partial for device-level referral abuse controls.

## Reporting definitions
- Cohort month is the month of a customer's first completed, paid order at the selected store.
- Repeat customer means at least two completed, paid orders by the selected report end.
- Segment recency is calculated against the report end: recent is 30 days; at-risk is 31–90 days with at least two orders; lapsed is older than 90 days.
- Revenue is returned in minor currency units; no currency conversion is performed.

## Deferred acceptance
- Typecheck/build, tests, query-plan performance, PostgreSQL/RLS, date-boundary/data reconciliation and browser acceptance are deferred to the user's local validation window.

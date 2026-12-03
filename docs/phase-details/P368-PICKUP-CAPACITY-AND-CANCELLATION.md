# P368 — Atomic pickup capacity reservation and cancellation

## Delivered
- Parent pickup legs now retain the exact store pickup-window ID.
- Tenant mirror creation locks the selected window, checks capacity and increments reserved count in the same tenant transaction as the mirror insert.
- Multi-store mirror sync compensates earlier holds and decrements capacity if a later store cannot reserve its selected window.
- Customer cancellation is allowed only before any store marks a leg ready; it cancels all mirror/parent legs and releases every reserved slot.
- Cancelled plans can be replaced with a new plan and idempotency key; active parent-order uniqueness is enforced with a partial unique index.
- Parent/tenant pickup leg states include cancellation; store sync refuses to advance a cancelled parent plan.

## Boundaries
- Capacity is reserved per published pickup window; route-time optimization and customer mobile slot-selection UX remain.
- Local migrations, concurrent-booking stress tests, RLS, device/browser, build/typecheck/tests remain owner-deferred.

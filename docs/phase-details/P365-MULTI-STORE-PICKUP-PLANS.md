# P365 — Multi-store pickup plan and coordinated pickup windows

## Delivered
- Added customer-scoped parent pickup runs with one leg per child store, ordered by pickup-window start.
- Customer submits a slot for every child store. Windows are bounded to the next seven days, 15–120 minutes each, with a minimum 30-minute inter-store travel buffer.
- Each leg captures the store pickup address, HMAC-derived per-leg pickup code hash, COD amount and collection state.
- Pickup codes are deterministic HMAC-derived per customer/run/leg and are stored only as hashes; code material is returned to the authenticated customer.
- Added customer GET/POST pickup consolidation endpoints, idempotent plan creation and append-only parent pickup events.
- COD legs are identified from child payment method and amount; prepaid legs are marked not_required.

## Boundaries
- Store-side ready/collected hand-off, pickup-code verification and COD receipt settlement are the next phase.
- Customer mobile slot selection UI and Store Admin pickup queue are not yet wired.
- Local migration/RLS, concurrency, code secrecy, builds/typecheck/tests and device/browser acceptance remain owner-deferred.

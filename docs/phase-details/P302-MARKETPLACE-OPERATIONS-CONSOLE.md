# P302 — Cross-store Marketplace Operations Console

## Source implementation
- Added a read-only Superadmin parent-order listing with bounded pagination, status filtering and search by parent order number/ID, customer UUID, store/tenant name and child order ID.
- Responses include parent lifecycle/payment/fulfilment totals, child store/order references, saga checkpoint states and the latest twelve append-only parent events. Customer addresses/profile payloads and provider secrets are excluded.
- Added a persisted platform-role permission predicate and SELECT-only RLS extensions for parent orders, child links, lifecycle events and P301 saga context/checkpoints. Existing customer ownership policies and write paths are unchanged.
- Extended the existing Superadmin Marketplace Route workspace with searchable cross-store operations and lifecycle details. Seller Linked Account, refund, Razorpay reconciliation and saga recovery actions remain separate and governed.

## Acceptance boundaries
- GAP-188 is resolved at source level for parent-order references, cross-store support view and operations console.
- Read access requires persisted `platform.marketplace.route.read`; no mutation endpoint is added.
- Migration/rollback execution, PostgreSQL RLS, API authorization, typecheck/build, automated tests and browser acceptance remain deferred to the user's local validation window. No production acceptance is claimed.

# P357 — Signed multi-pickup carrier webhooks and per-leg progress

## Delivered
- Added a platform-level HMAC-SHA256 carrier webhook endpoint using the raw request body, timing-safe signature comparison and carrier-specific webhook secrets.
- Webhook field paths are configurable for event ID, parent run reference, owner user ID, tracking code, provider run ID, pickup reference and status.
- Added a tenant/user-scoped, append-only provider event ledger with event-ID replay and payload-conflict detection.
- Added per-pickup parent-run status: queued, picked up, in transit, awaiting recipient proof or attention required.
- Provider "delivered" events move the run/leg to attention_required with recipient-proof-required evidence; they never mark the underlying delivery delivered.
- Corrected parent delivery service transaction helper to set app.user_id locally, rather than importing a non-exported tenancy helper.

## Boundaries
- Webhooks update the platform parent-run legs only. They do not mutate child tenant delivery records or bypass store order-out-for-delivery and recipient POD/OTP rules.
- Named carrier certification, store-side status convergence and live webhook delivery remain outstanding.
- Local migration/RLS, signature replay tests, concurrency, build/typecheck and browser/provider acceptance remain owner-deferred.

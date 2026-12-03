# P359 — Customer and store delivery tracking surfaces

- Store Admin delivery queue now displays the external multi-pickup carrier status and shared tracking code separately from the internal delivery status.
- Customer mobile marketplace order detail now loads the parent delivery consolidation run, can request a shared route plan, and displays carrier/run status, tracking code, route ETA/preview and per-store pickup-leg status.
- Provider-delivered remains explicitly recipient-proof pending; the customer surface does not claim completion based on carrier status alone.
- Mobile/browser/build/typecheck and API integration acceptance remain owner-deferred.

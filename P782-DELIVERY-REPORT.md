# P782 Delivery Report

Delivered bounded batch recovery for unresolved Delhivery warehouse pickup requests. The Store Admin action invokes a tenant/store-scoped API that checks up to 50 eligible shipments sequentially through the existing tracking-evidence reconciler, isolates per-shipment errors and reports aggregate outcomes. No pickup request is resubmitted.

Source contract authored, not executed. Build, PostgreSQL/RLS, API, concurrency, browser and provider acceptance remain owner-deferred. No gap status promotion.

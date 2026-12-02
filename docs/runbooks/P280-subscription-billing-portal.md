# P280 Subscription Billing Portal Runbook

1. Sign in to Store Admin with a tenant member holding subscription read/manage permissions.
2. Open Subscription billing and load the portal to review plan, status, billing period, entitlements and monthly usage.
3. Use Print / Save PDF on an invoice to open the browser print dialog. Verify the immutable invoice/GST snapshot before saving.
4. For an open invoice, use Pay invoice only after the P279 payment adapter and subscription callback are configured.
5. Review payment attempts and provider references in Payment history. Browser return is informational; only the signed provider callback settles payment.
6. Usage writes require an enabled plan entitlement and remain within the configured monthly limit. Reuse the same idempotency key only for the exact same quantity.

Local PostgreSQL concurrency, provider sandbox, browser and print-to-PDF acceptance remain required.

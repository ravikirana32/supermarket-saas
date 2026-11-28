# P30 Implementation Checklist

- [x] Add plan entitlement table and plan catalog API.
- [x] Add tenant usage event ingestion with idempotency and entitlement-limit enforcement.
- [x] Add subscription invoice, line, credit note and payment-attempt schema.
- [x] Add HMAC verified provider payment confirmation and webhook event deduplication.
- [x] Add subscription grace/suspension/trial-expiry lifecycle operation.
- [x] Add tenant domain registration and verification-token flow.
- [x] Add per-tenant feature flags; keep AI disabled by default.
- [x] Add platform commercial overview API and initial superadmin dashboard.
- [x] Preserve existing P05 tenant provisioning and platform permission model.
- [x] Update roadmap, tracker, README, migration guide and master gap register.
- [ ] Apply migration against PostgreSQL and verify rollback.
- [ ] Run backend semantic TypeScript typecheck and Vitest.
- [ ] Run API integration tests for subscription lifecycle, invoices, webhook replay and usage concurrency.
- [ ] Configure real PSP adapter and production secrets.
- [ ] Configure scheduler, email/SMS dunning, DNS/TLS automation and accounting/tax workflows.
- [ ] Complete security, tenant-isolation and production readiness gates.

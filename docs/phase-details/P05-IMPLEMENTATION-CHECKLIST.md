# P05 Implementation Checklist

- [x] Persisted platform role mapping and authorization middleware.
- [x] Remove `x-platform-admin` header as privilege proof.
- [x] Subscription plan and tenant subscription schema/models.
- [x] Tenant provisioning with owner membership and default organization.
- [x] Tenant listing/status/subscription APIs.
- [x] Organization create/update APIs under tenant context.
- [x] Platform audit event writer and request correlation IDs.
- [x] Authentication route rate-limit bootstrap.
- [x] Migration advisory lock and checksum validation.
- [x] P05/P06 documentation and gap register update.
- [ ] Execute migrations on PostgreSQL.
- [ ] Run TypeScript build/tests and API integration tests.
- [ ] Add secure platform operator bootstrap and platform role assignment UI/API.
- [ ] Replace in-memory limiter with Redis.
- [ ] Add subscription billing lifecycle and entitlement enforcement.
- [ ] Add audit retention/export and outbox.

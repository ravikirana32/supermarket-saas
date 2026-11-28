# P154 — GR-07 Evidence Provider Integration Readiness

## Delivered
- Added a provider adapter contract defining health-check, retrieve and delete capability boundaries.
- Added configuration validation for provider code/type, HTTPS endpoint, external `secret://` reference, bucket/container and region.
- Added persistence for provider configuration metadata and append-only provider health history. Secret material is never stored; only an external secret reference is stored.
- Added platform APIs to read/update provider metadata and request an adapter readiness health check.
- Added Superadmin Evidence Provider tab with configuration, adapter status, health history and required contract test matrix.
- Added required provider contract test matrix covering health, retrieval byte integrity and idempotent deletion.
- Health checks explicitly return `not_configured` until an approved adapter is registered; no network call is made.
- Provider retrieval/deletion remain disabled. This phase does not claim connectivity, retrieval, integrity verification or object deletion.

## Security
- Configuration mutation and health-check requests require recent MFA and `platform.notifications.delivery.manage`.
- Configuration read requires `platform.notifications.delivery.read`.
- Only HTTPS endpoints are accepted; embedded endpoint credentials, query strings and fragments are rejected.
- Credentials are represented only by a constrained external secret reference. Secret values are not accepted or returned.
- No generic HTTP client or arbitrary endpoint fetch is introduced.

## Validation boundary
Source contracts, API/UI wiring and syntax checks are included. PostgreSQL migration, live secret-manager resolution, live provider health/retrieval/delete, MFA/RBAC and browser acceptance remain pending.

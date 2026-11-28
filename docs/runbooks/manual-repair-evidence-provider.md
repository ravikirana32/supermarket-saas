# Manual repair evidence provider readiness — P154

1. Select an approved provider type and obtain the provider's documented HTTPS API contract.
2. Provision credentials in an approved external secret manager. Enter only the `secret://...` reference in Superadmin; never paste secret values into the app.
3. Confirm endpoint, bucket/container, region, ownership and access policy with the platform security owner.
4. Save configuration metadata. Saving does not register an adapter or establish connectivity.
5. Use the readiness check only after a provider adapter has been implemented and registered. Until then, `not_configured` is the expected result and no network request is made.
6. The adapter must implement health check, retrieve and delete. Retrieval must return bytes so the application can independently calculate SHA-256 and byte count.
7. Deletion must be idempotent, accept the stable idempotency key, and return an unambiguous confirmed outcome. Legal hold and retention checks remain application-side mandatory gates.
8. Do not enable evidence retrieval or deletion based on configuration metadata alone. Complete PostgreSQL, secret-manager, provider, MFA/RBAC and browser acceptance first.

## Current P154 status
The provider metadata/readiness surface is implemented, but no provider adapter is registered. The readiness endpoint intentionally records `not_configured` and makes no network request. Do not treat configuration metadata as proof of provider connectivity.

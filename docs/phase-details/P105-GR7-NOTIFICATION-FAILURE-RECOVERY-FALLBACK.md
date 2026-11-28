# P105 — GR-07 Notification delivery failure recovery & channel fallback

## Delivered

- Migration `202611260087-gr07-notification-failure-recovery-fallback.sql` adds explicit transient/permanent classification and a one-shot cross-channel fallback record to `identity.notification_outbox`.
- The outbox worker classifies network failures, HTTP 408/409/425/429 and 5xx as transient; ordinary 4xx responses are permanent and do not consume repeated automatic retries. Transient failures retain bounded exponential retry and the existing max-attempt/dead-letter boundary.
- Verified alternate-channel fallback is queued once using a deterministic child outbox idempotency key. Provider `bounced` and `permanently_failed` callbacks can initiate this fallback; complaints, delivered outcomes, transient failures, same-channel destinations, unverified destinations and previously dispatched fallbacks are blocked.
- Provider terminal outcomes block the original notification from further worker claims and operator requeue. Superadmin delivery history exposes provider status, failure class and fallback queue state without exposing destinations or payloads.
- Added a deterministic failure-policy probe and P105 source-verification probe.

## Important enablement boundary

The fallback path intentionally requires `fallback_channel`, `fallback_destination`, and `fallback_verified_at` to be populated together. The schema comments reserve these fields for a trusted contact-verification workflow. The current identity schema does not contain a verified email/phone enrollment record, so this phase does **not** provide a UI or public API that lets an operator self-assert a destination as verified. Until a trusted verification workflow populates these fields, fallback remains safely disabled for those records. Do not populate `fallback_verified_at` from an untrusted client.

## Validation

- Failure policy probe: 13/13 PASS.
- Source verification: 14 assertions (run during packaging).
- P104/P103/P102 regressions: run during packaging.
- Worker JavaScript syntax and package JSON parse: run during packaging.
- Full dependency-backed builds/typechecks, PostgreSQL migration execution, forced-RLS/cross-tenant/concurrency acceptance, provider sandbox and actual email/SMS delivery remain deferred to the final local validation cycle.

## Gap status

No global gap status promotion. GAP-108 remains PARTIAL. Global counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

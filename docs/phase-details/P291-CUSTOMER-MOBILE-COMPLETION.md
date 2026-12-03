# P291 — Customer Mobile Completion

## Source implementation
- Added tenant-scoped Expo push device registration, listing and revocation APIs. Device ownership is resolved from the authenticated customer identity; token and device identifiers are never returned by list APIs.
- Added a forced-RLS device registry with unique tenant/device and tenant/token constraints, active-device indexing and a rollback migration.
- Customer order lifecycle transactions now enqueue one idempotent push outbox event per active registered device, alongside existing verified email/SMS channels. Push enqueue remains in the order transaction and never calls a provider inline.
- Extended the notification outbox worker with opt-in Expo Push API delivery (EXPO_PUSH_ENABLED=true), bounded title/body payloads, HTTPS endpoint enforcement and retry/dead-letter handling. Expo ticket acceptance is recorded as sent; handset receipt/delivery is not inferred.
- Customer mobile exposes explicit enable/disable actions for push permission and device registration. Expo notifications/device packages and native notification plugin configuration are included.
- Customer mobile can request foreground location permission and use Expo reverse geocoding to prefill address fields. The user reviews and saves the address; location permission is not requested until the user taps the action.
- Existing authenticated profile, saved-address, preferences, versioned consent, data export and deletion-request APIs remain integrated. Existing transactional notification consent and verified email/SMS fallback rules are preserved.

## Operational configuration
- Install the customer-mobile workspace dependencies and rebuild native binaries after adding expo-notifications and expo-device.
- Set EXPO_PUSH_ENABLED=true on the notification worker. Optionally set EXPO_PUSH_URL and EXPO_ACCESS_TOKEN; the default endpoint is Expo's HTTPS push endpoint.
- Push permission is requested only after the customer explicitly enables it. Push events are enqueued only for active devices and when order updates are enabled.
- Location is resolved on-device through Expo Location. No third-party geocoding API key or server-side location history is introduced.

## Deferred acceptance
- Per project instruction, typecheck/build, automated tests, migrations/rollback execution, PostgreSQL RLS/concurrency, Expo provider acceptance, and Android/iOS physical-device verification are deferred to the user's local validation window.
- Expo push ticket acceptance does not guarantee handset delivery. Production delivery receipts and invalid-token cleanup remain operational follow-up work.

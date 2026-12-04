# P415 — Driver invitation email delivery

## Delivered
- Driver invitation creation now queues an email notification in `identity.notification_outbox` when the invited active tenant member has an email address.
- Email payload contains the store and invitee names, single-use invitation token, expiry timestamp and the API acceptance endpoint/method.
- The outbox idempotency key is derived from the invitation ID. Invitation creation and notification enqueue commit atomically.
- No notification is queued when no email address exists; the invitation record and token remain available to the Store Admin workflow.

## Remaining
- GAP-192 remains PARTIAL for SMS delivery, DST/device acceptance and operational mobile validation.
- Email provider delivery, API/build and mobile/browser acceptance remain owner-deferred.

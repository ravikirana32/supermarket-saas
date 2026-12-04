# P538 — Exchange replacement recipient proof of delivery

## Delivered
- Added customer-owned OTP challenge issuance for exchange replacement fulfilments awaiting recipient proof.
- OTP issuance requires the authenticated customer linked to the exchange, an active SMS adapter, per-fulfilment cooldown/hourly limits and a five-minute expiry.
- OTP validation uses HMAC digests and timing-safe comparison; repeated invalid attempts lock the challenge.
- Delivery completion requires recipient name, signature text and a consumed valid OTP challenge.
- Successful proof creates immutable delivery evidence, transitions fulfilment to delivered and exchange quote to fulfilled.
- Proof challenge and proof records are tenant-RLS protected; proof records are append-only.

## Validation
- Focused source contract authored, not executed.
- SMS provider, PostgreSQL/RLS, OTP abuse controls, TypeScript/build and customer browser acceptance remain owner-deferred.
- Photo evidence and guest customer proof are not included. GAP-211 remains PARTIAL.

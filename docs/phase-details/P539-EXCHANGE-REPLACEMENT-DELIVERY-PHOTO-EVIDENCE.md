# P539 — Exchange replacement delivery proof photo evidence

## Delivered
- Extended exchange recipient proof with optional JPEG/PNG photo evidence.
- Data URLs are strictly parsed, capped at 600 KiB and checked against image magic bytes.
- Photo bytes are SHA-256 hashed and stored alongside immutable recipient signature/OTP proof.
- Added a customer-owned private/no-store photo retrieval endpoint.
- Retrieval recomputes SHA-256 and rejects corrupted evidence.
- Database constraints enforce supported MIME types, byte limits and hash presence.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, photo upload/retrieval, storage sizing, build and customer browser acceptance remain owner-deferred.
- Guest proof remains open. GAP-211 remains PARTIAL.

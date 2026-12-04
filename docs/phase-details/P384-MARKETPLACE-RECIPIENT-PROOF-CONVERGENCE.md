# P384 — Native recipient proof convergence for marketplace delivery runs

## Delivered
- Carrier webhook synchronization now records the parent run owner and parent leg identity on each child-tenant delivery row. Existing linked rows are backfilled by the migration.
- When the assigned driver submits the existing OTP-verified signature/photo proof, the same database transaction marks the child delivery delivered and updates the matching parent marketplace leg to delivered.
- The proof update is bound to the persisted parent run/leg mapping, tenant, child delivery and parent user RLS context; no client-supplied parent identifiers are trusted.
- Parent leg records store proof confirmation time and actor, and the parent run is marked delivered only when every store leg has completed native recipient proof. Otherwise it remains in the appropriate in-transit/attention state.
- Carrier-reported delivered remains awaiting_recipient_proof; only the native OTP/signature/photo workflow completes the parent delivery.
- Customer marketplace tracking now displays the per-store recipient-proof confirmation timestamp.

## Boundaries
- This sync covers the current multi-pickup carrier run path. Named carrier certification, real-world provider acceptance and exceptional/manual proof recovery remain outstanding.
- Local migration/RLS, transaction integration, TypeScript/build, API and mobile/browser acceptance remain owner-deferred.

## Acceptance
- Added focused P384 source contract tests; authored but not executed here.

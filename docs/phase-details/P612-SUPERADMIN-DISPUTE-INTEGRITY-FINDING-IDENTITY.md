# P612 — Superadmin dispute integrity finding identity

## Delivered
- Superadmin chargeback integrity findings now render a dispute identifier when the finding has no outbox row.
- The UI labels each identifier as an outbox or dispute reference.
- React list keys use the available outbox/dispute identifier, avoiding duplicate null keys for dispute-originated findings.
- Corrected the P611 source regression contract's escaped regular expressions and added route/UI integration assertions.

## Validation
- Source contract authored/corrected, not executed.
- Browser, TypeScript/build, API, PostgreSQL/RLS and finance acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.

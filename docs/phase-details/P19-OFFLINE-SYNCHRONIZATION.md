# P19 — Offline Synchronization

## Delivered source scope
- PostgreSQL tenant-scoped inbox for terminal-originated event envelopes, with stable UUID event IDs, per-terminal sequence, schema version, occurrence/receipt timestamps, SHA-256 payload fingerprint and processing state.
- Tenant/store/terminal foreign-key binding, unique event and sequence constraints, RLS policies, cursor and conflict tables.
- Authenticated terminal sync endpoints: `GET /api/sync/status`, `POST /api/sync/push`, `GET /api/sync/pull`.
- Push batch limits (100), strict Zod envelope validation, payload limit (64 KB), duplicate replay recognition, event-ID payload mismatch conflict recording and stale-sequence rejection.
- Electron append-only JSONL local event journal, local monotonic sequence, UUID event IDs, pending list, explicit acknowledgements and summary through trusted IPC.
- POS UI queue visibility, diagnostic event enqueue, manual sync trigger and honest result messaging.
- Sync failure leaves unacknowledged local journal records intact.

## Critical processing boundary
The server currently accepts uploaded envelopes into `review_required` with `DOMAIN_HANDLER_NOT_CONFIGURED`. It does not post a bill, tender, cash movement or inventory movement. A 202 response means received for review, not applied. The sample operator-note event is diagnostic only. Do not use the current generic queue as a production sales settlement mechanism.

## Offline payment and stock safety
- Offline card/UPI/provider success is not supported and must not be inferred.
- No offline cash checkout integration exists yet. Existing P15 checkout still depends on server pricing, inventory and P17 cash shift checks.
- Store-edge stock authority, stale stock policy, reservation replication and oversell conflict resolution remain open.
- Catalogue/pricing/tax/inventory delta producers are not connected; `/sync/pull` currently returns an empty versioned cursor response and explicit dataset publication states.
- Local event journal is JSONL, not SQLite. It is append-only at the application layer but does not yet implement journal compaction, disk quota management, encryption-at-rest, crash-recovery fsync guarantees or cross-process locking.

## Security
- Sync routes require staff authentication, tenant membership, terminal secret and active store membership through existing middleware.
- Events are bound to the authenticated terminal's tenant/store; clients cannot submit tenant/store/terminal IDs in event payload envelope fields.
- Payload hash mismatch on an already-seen event ID creates a conflict record.
- RLS is enabled and forced for all new tables.
- Deploy migration 017 before enabling sync routes.

## Verification boundary
Source-level tests and static checks are included. No live PostgreSQL migration, RLS, API request, Electron packaging, offline restart, network fault, concurrent terminal or end-to-end sales test was executed in this delivery.

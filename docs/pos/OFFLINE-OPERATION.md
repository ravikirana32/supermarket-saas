# Offline POS and Synchronization Protocol

## Topology
POS terminal SQLite -> store edge API/PostgreSQL -> cloud sync API/PostgreSQL.

## Event envelope
eventId, eventType, schemaVersion, tenantId, organizationId, storeId, deviceId, terminalId, sequenceNumber, aggregateId, aggregateVersion, occurredAt, createdAt, payload and idempotencyKey.

## Transactional outbox
The business transaction and outbox record are committed in one local database transaction. Events remain pending until a durable acknowledgement is received. Retries use exponential backoff and the same idempotency key.

## Inbox deduplication
The receiver stores event IDs under a unique constraint and processes each event exactly once at the business-effect level. Transport may be at-least-once.

## Conflict policy
- Sales: immutable.
- Payments: provider-confirmed state.
- Stock: append-only movements and reconciliation.
- Prices/config: versioned and effective-dated.
- Customer profiles: field-level merge policy.
- Reservations: atomic when connected; conservative policy offline.

## Last item / overselling
When edge is reachable, edge is the store-local authority for reservations. During total network partition, strict global stock guarantees are impossible; use a configured offline allowance and reconciliation queue.

## Recovery
Never discard unacknowledged events. Persist checkpoints, monitor queue age, support replay, dead-letter/quarantine invalid events and provide audited manual resolution.

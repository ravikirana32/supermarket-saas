# P498 Implementation Checklist

- [x] Extend stale submission query to active-tenant-wide scope.
- [x] Return dispute/provider identity in queue records.
- [x] Add tenant-wide queue preview and bounded batch reconciliation API.
- [x] Reconcile each item against its own dispute ID.
- [x] Isolate per-item errors and preserve append-only provider history.
- [x] Add tenant-wide RefundDisputes UI controls.
- [x] Add focused regression contract and update roadmap/gap register.
- [ ] Execute PostgreSQL/RLS/provider sandbox/API/build/browser acceptance locally.

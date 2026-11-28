# P124 Implementation Checklist

- [x] Add shared SIGTERM/SIGINT lifecycle coordinator.
- [x] Stop claiming new tenant batches after shutdown request.
- [x] Allow active tenant transaction to finish or roll back through the shared transaction wrapper.
- [x] Close PostgreSQL pool once from the worker `finally` path.
- [x] Add repeated-signal handling and slow-drain warning telemetry.
- [x] Integrate lifecycle handling into automatic handover worker.
- [x] Integrate lifecycle handling into acknowledgement-timeout/re-escalation worker.
- [x] Add executable lifecycle contract and P114–P123 regression verifier.
- [x] Add root/API package scripts and operator runbook.
- [x] Preserve prior cumulative files and gap history.
- [ ] Run live process-supervisor restart and scheduler acceptance.
- [ ] Run PostgreSQL transaction interruption and seeded worker stress.
- [ ] Run final forced-RLS, cross-tenant and browser/operator E2E acceptance.

# P168 — GR-07 Executable PostgreSQL Acceptance

P168 adds a database-backed acceptance suite to replace reliance on adapter-only checks for the GR-07 governance invariants. It is intentionally opt-in and refuses to run without explicit disposable-target acknowledgement and a test-like database name.

Scenarios:
1. Unknown provider revocation fails with a stable not-found error and does not change governance, approvals or audit rows.
2. Repeated approval by the same actor is rejected.
3. A second actor using the already-used role is rejected.
4. A distinct platform operations actor can complete dual control.
5. Concurrent security/operations approvals persist two distinct actor IDs and two distinct roles.
6. Revocation clears approvals, sets the revoked state and `production_revoked`, leaves production disabled, and appends a hash-linked audit event.
7. Direct audit mutation remains blocked by the append-only trigger.

The suite does not cover HTTP authentication, MFA token expiry or browser interactions. Those remain separate P169 acceptance work.

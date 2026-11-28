# P206 — GR-07 Audit Integrity Verification, Outbox Operations and Provider Failure Simulation

## Objective
Build the operational layer on top of P205 durable audit and upload-recovery contracts: scheduled integrity verification, tenant-scoped outbox observability, deterministic provider-timeout recovery simulations and dual-control evidence-cleanup authorization.

## Delivered
- Audit integrity evaluator distinguishing HEALTHY, DEGRADED, FAILED and NOT_OBSERVED; missing database observation is never healthy.
- Scheduler decision primitive for disabled, due, wait and active-lease states; per-tenant schedule and lease schema.
- Tenant-filtered outbox aggregates and redacted dead-letter summaries.
- Dead-letter replay authorization requiring tenant match, permission, MFA, recent ten-minute step-up, reason and idempotent command ID.
- In-memory provider failure harness for timeout-before-write and timeout-after-write. HEAD metadata is checked before retries; after-write ambiguity recovers without duplicate PUT.
- Cleanup request, approval and execution authorization with requester/approver/executor separation, MFA, expiry, digest/size checks and fresh retention/legal-hold checks.
- SQL schedule, immutable integrity run/discrepancy history, cleanup approval/event tables, forced tenant RLS and outbox dead-letter operational fields.
- Contract tests, verifier, JSON artifacts and operator runbook.

## Safety and transaction requirements
- A scheduler must claim bounded tenant work using database-time leases and an advisory/distributed lock. The JavaScript planner does not provide distributed coordination.
- Full-chain verification must read a consistent chain/head snapshot. Persist each run and its discrepancies append-only in a tenant transaction.
- Dead-letter replay must update the outbox and append the audit event in one transaction with a unique operator command ID.
- Provider writes use immutable identity and conditional/idempotent semantics. On timeout, perform HEAD and compare exact digest, byte count and version before retry.
- Cleanup authorization is not deletion. At execution, re-read evidence commit state, exact object version, legal hold and retention. A real provider adapter and approval are not included.
- The provider harness is an in-memory simulation and does not prove real object-store/network behavior.

## Readiness
BLOCKED. Migration is not applied, no PostgreSQL scheduler/worker or provider is configured, and no actual audit/outbox rows or cleanup records were observed. Product gaps remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED (163 outstanding); no product gap ID changed.

## Next
P207 — GR-07 database-backed audit verification worker, outbox operations API and provider acceptance handoff.

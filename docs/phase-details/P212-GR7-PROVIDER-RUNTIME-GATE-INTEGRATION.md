# P212 — GR-07 Provider Runtime Gate Integration

## Objective
Move P211 from an authorization helper to a real provider operation boundary, with race-resistant control enforcement and auditable outcomes.

## Design
- The P212 repository opens a tenant-scoped transaction and locks the registered provider row with FOR SHARE.
- It locks all existing emergency-control rows for that provider, including pending requests, so P210 approval/re-enable cannot race an in-flight provider operation. P210 emergency request creation already takes a provider FOR UPDATE lock.
- It locks the selected break-glass grant row for the duration of the operation. Grant revocation/expiry updates must wait until the operation completes; expired grants fail closed.
- It checks provider ACTIVE state, emergency-control scope, break-glass scope and registered HTTPS endpoint origin before invoking the supplied operation callback.
- The external request executes while the transaction locks are held. A final append-only event records success/failure, duration and a sanitized error code before the transaction commits.
- Refund-dispute evidence submission uses provider.write; provider status reconciliation uses provider.read. Both now require the P212 executor. A missing executor fails before fetch.
- Operation history is exposed through a permission-protected, tenant-scoped API.

## Operational notes
- Register and sandbox-certify provider codes in P208/P209 before activation. Unknown/inactive providers are denied.
- Keep provider request timeouts bounded; DB row locks are intentionally held until the remote request finishes.
- Break-glass remains scoped to tenant, provider, action and expiry, and its access assertion is appended before provider I/O.
- Never log provider credentials or evidence payloads.

## Acceptance boundary
Source tests do not prove PostgreSQL lock scheduling, forced RLS, migration application, TypeScript build, external network behavior or production break-glass controls. Runtime acceptance is mandatory.

# P314 — Store driver onboarding and invitation lifecycle

## Scope
- Add secure, hashed, single-use driver invitation tokens scoped to tenant/store and a pre-existing active tenant member.
- Store Admin can invite, list and revoke driver invitations; new invitations revoke older pending invitations for the same user/store.
- Invite acceptance requires authenticated identity matching the invitee, active tenant membership, valid unexpired token and active store.
- Acceptance activates the store membership and creates the driver profile idempotently; repeated acceptance by the same invitee replays safely.
- Add driver profile listing and tenant RLS for invitation/profile data.

## Boundaries and deferred acceptance
- Invitation token is returned once to the authorized Store Admin for secure delivery; this phase does not claim email/SMS delivery.
- User-run migration/rollback, PostgreSQL/RLS/concurrency, build/typecheck, automated test execution and mobile/browser acceptance remain deferred.

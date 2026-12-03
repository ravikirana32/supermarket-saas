# P297 — Customer Privacy Operations Runbook

## Customer endpoints
- GET /api/commerce/customer/privacy/requests — view own privacy request history.
- POST /api/commerce/customer/privacy/export — return an expanded customer-scoped export and mark the export request completed with a SHA-256 fingerprint.
- POST /api/commerce/customer/privacy/deletion — submit a deletion request. Submission does not immediately erase data.

## Tenant-owner administration
Requires the commerce.customer.privacy.manage permission.
- GET /api/commerce/privacy/requests?status=requested — review requests.
- GET /api/commerce/privacy/requests/:requestId — inspect append-only request events and holds.
- POST /api/commerce/privacy/requests/:requestId/decision — approve or reject with a note.
- GET/POST /api/commerce/privacy/holds — list or create legal, financial, dispute and operational holds.
- DELETE /api/commerce/privacy/holds/:holdId — release a hold with a required audit note.
- GET/PUT /api/commerce/privacy/retention-policy — inspect or update notification retention.

## Deletion behavior
Approval is blocked while active holds, active orders or unsettled refunds exist. The workflow creates an operational/financial hold for active orders or unsettled refunds so an owner can resolve and release it before retrying approval.

Approved deletion pseudonymizes the tenant customer profile and redacts saved addresses, verified notification contacts/challenges, notification destinations/payloads, order address snapshots and customer notes. It deactivates referral codes and removes customer preferences and push-device registrations. Open payment disputes also block deletion and create a dispute hold. Completed financial/order/consent history remains. The global identity.users record is not deleted because it may be shared by other tenant memberships or roles.

## Retention worker
Run once:
`pnpm --dir backend/api run commerce:customer-privacy-retention-worker -- --once`

Run continuously:
`pnpm --dir backend/api run commerce:customer-privacy-retention-worker`

The worker redacts notification payloads after notificationPayloadRetentionDays and destinations/user linkage after notificationDestinationRetentionDays. Defaults are 90 and 365 days; destination retention cannot be shorter than payload retention. Privacy audit retention has a minimum seven-year policy floor. The worker records tenant-scoped run counts.

## Deferred
The user will run migration/rollback, typecheck/build, automated tests, PostgreSQL/RLS/concurrency, browser/mobile and operational acceptance locally. Legal policy review is an external governance gate.

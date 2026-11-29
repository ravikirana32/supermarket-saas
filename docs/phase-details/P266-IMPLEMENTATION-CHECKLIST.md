# P266 Implementation Checklist

- [x] Add tenant-scoped cancellation request and refund tables with forced RLS.
- [x] Add customer idempotent cancellation/return request API.
- [x] Add verified guest cancellation/return request API.
- [x] Add store cancellation request list, approve and reject APIs.
- [x] Cancel eligible unpaid orders and release stock/delivery reservations.
- [x] Create full online refund record and dispatch through provider refund adapter.
- [x] Preserve accepted/rejected/unknown dispatch outcomes.
- [x] Add signed provider refund confirmation callback with amount/currency/event idempotency.
- [x] Add MFA-protected manual COD/provider-rejection refund evidence.
- [x] Add web, Expo and superadmin/store review UX.
- [x] Add env config, migration/rollback, contract tests and phase docs.
- [ ] Execute PostgreSQL/RLS migration and store/customer authorization tests.
- [ ] Execute provider refund sandbox accepted/rejected/unknown/duplicate callback scenarios.
- [ ] Execute manual cash/bank evidence audit and browser/mobile/superadmin E2E.
- [ ] Implement partial refunds, return receipt/restocking, exchange and chargeback/dispute linkage.

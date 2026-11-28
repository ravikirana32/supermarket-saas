# P85 — GR-07 / GAP-107 Customer Credit Note & Account Balance Integration

## Objective

Deliver customer credit notes as a controlled alternative to cash/provider refunds for eligible POS return adjustments, maintain a tenant-scoped customer credit balance, and allow the credit to be redeemed as a POS tender with balanced finance accounting.

## Delivered

- Added `billing.customer_credit_notes` with customer, store, originating return adjustment, currency, issued amount, remaining amount, status, idempotency key and request fingerprint.
- Added append-only `billing.customer_credit_note_events` for issuance and redemption, including post-event balance and bill/tender references.
- Added forced tenant RLS to both credit-note tables.
- Added an immutable event trigger that rejects event update/delete.
- Added finance liability account `2310` — Customer store credit liability — to tenant finance initialization and migration seeding.
- Added an idempotent issue service that requires a posted `return` adjustment linked to an active customer, serializes issuance per idempotency key, and caps credit against the return value after non-failed refund intents and prior credit notes.
- Issuance creates the credit note, append-only issuance event and balanced journal in one tenant transaction. The journal debits sales returns and output GST reversal and credits customer store-credit liability.
- Added MFA-protected `POST /billing/customer-credit-notes` and tenant-scoped `GET /billing/customers/:customerId/credit-notes`.
- Added `store_credit` as a supported POS tender. The checkout transaction atomically validates customer/store/currency/note ownership, deducts available credit, creates the tender and append-only redemption event.
- Store credit is immediately confirmed and can be combined with cash. It is deliberately blocked from combining with pending UPI/card/external tenders so a later provider timeout/cancellation cannot strand already-consumed customer credit.
- Finance POS bill posting debits account 2310 for confirmed store-credit tenders, consuming the liability against the sale.
- POS desktop can load a customer's available credit notes, select one as a split-payment tender, and present a manager-gated credit-note issuance form linked to a posted return adjustment.
- Updated the master gap register and migration index.

## Security and accounting boundaries

- Tenant identity is derived from authenticated tenant context; customer IDs and credit-note IDs are verified within the tenant.
- Issuance requires recent MFA and `billing.customer.credit.manage`.
- Credit redemption requires the POS checkout permissions and validates the note's customer, store, currency, active status and remaining balance inside the checkout transaction.
- Integer minor units are used for all amounts.
- Credit issuance and redemption are atomic with their associated financial/billing mutations.
- A customer credit note is a store-credit liability, not a cash refund and not a provider settlement.
- Credit notes cannot be issued against `void` or `exchange` adjustments; exchange credit continues to use the dedicated exchange ledger.
- No credit-note void/reversal workflow or cross-store redemption is included in P85.

## Validation performed

- P85 dependency-free source contract probe: 27/27 PASS.
- P85 issuance/redemption boundary vectors: 7/7 PASS.
- Migration static assertions: 10/10 PASS.
- TypeScript syntax/transpilation checks for all six changed TS/TSX source files: PASS.
- SQL migration static checks: PASS.
- Full dependency-backed TypeScript build, migration execution, PostgreSQL forced-RLS/concurrency tests, POS API integration and full financial E2E remain deferred to the final local/deployed validation cycle.

## Gap outcome

GAP-107 remains PARTIAL pending database/runtime acceptance and the remaining customer-credit reversal/void lifecycle. Source-level customer credit issuance, balance lookup, POS redemption and journal integration are now implemented. No gap status promotion is claimed.

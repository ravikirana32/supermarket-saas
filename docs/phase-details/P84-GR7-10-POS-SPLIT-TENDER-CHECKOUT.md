# P84 — GR-07 / GAP-100 POS Split-Tender Checkout

## Objective

Complete the POS application workflow for splitting one bill across multiple payment tenders, using the existing backend checkout contract. Preserve the existing split-cart staging workflow; split-cart and split-tender are separate operations.

## Delivered

- Replaced the POS desktop's hard-coded single-cash tender submission with an editable tender list supporting up to five tenders.
- Supported payment methods exposed by the existing billing contract: cash, UPI, card and external.
- Added amount entry in integer minor units for each tender.
- Added provider-code entry for non-cash tenders.
- Added add/remove tender controls, retaining at least one tender row and capping the list at five.
- Added client-side validation for positive integer amounts, mandatory non-cash provider codes and exact equality between the sum of tenders and the fresh server quote.
- Kept tender idempotency keys stable across retries by retaining each row ID until a successful checkout; a new set of keys is created only after success.
- Updated checkout messaging to show the actual returned bill status, paid amount and outstanding balance rather than always claiming the bill was posted.
- Preserved the existing backend's authoritative checks: maximum five tenders, positive amount shape, provider code for non-cash methods, and exact tender-total reconciliation with exchange credit.

## Lifecycle and safety

- Cash tenders continue to be confirmed under the existing backend cash rules.
- Non-cash tenders remain pending until the configured provider confirmation path confirms them; the UI does not treat a submitted UPI/card/external tender as paid.
- The client does not create a financial confirmation, alter provider status, or bypass existing payment callbacks.
- The existing checkout idempotency key and per-tender idempotency keys are reused after ambiguous failures.

## Validation performed

- Dependency-free source contract probe: 10/10 assertions PASS.
- Minor-unit reconciliation vectors: 6/6 PASS.
- ZIP CRC/integrity and SHA-256 verification performed after packaging.
- Full dependency-backed desktop build, API test suite, live PostgreSQL, provider sandbox, hardware terminal and full payment E2E are not run; they remain in the final local/deployed validation cycle.

## Gap outcome

GAP-100 remains PARTIAL. The POS now exposes split-tender checkout against the existing backend multi-tender contract. Richer customer profile maintenance, production printer qualification, provider-specific terminal integrations and live runtime acceptance remain. No gap status promotion is claimed.

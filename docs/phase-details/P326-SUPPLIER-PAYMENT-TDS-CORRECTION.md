# P326 — Supplier payment TDS contract correction

Corrected P325's service contract and payment reconciliation: the payment input type now declares all TDS fields, supplier-payment balance reads include posted supplier credit notes in both invoice and functional currency, legacy idempotency records without fingerprints replay safely, zero-rounded TDS is rejected, and the migration constrains withheld tax to the configured taxable base. Also corrected the route's digit validation expression.

This is a corrective hardening phase; runtime execution remains user-deferred.

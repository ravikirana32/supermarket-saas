# P335 — Supplier debit-note claim lifecycle

- Adds a supplier debit-note claim register linked to posted supplier invoice lines, P322 GRN match evidence and P320 supplier-accepted return receipt lines.
- Claim values derive from matched invoice unit price and tax; accepted return quantity is reserved across non-rejected claims to prevent duplicate claims.
- Adds issue, supplier acknowledgement/rejection and partial/full settlement workflows. Settlements link incoming posted supplier credit notes and do not create a second accounting journal; the credit note remains the single AP/GST posting source.
- Adds tenant RLS, immutable claim-line/event evidence, idempotency, MFA-protected state transitions and a read API.
- Local database/build/test and supplier operational acceptance remain deferred.

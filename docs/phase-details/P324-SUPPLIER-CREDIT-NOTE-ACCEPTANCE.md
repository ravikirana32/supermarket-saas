# P324 — Supplier credit note acceptance evidence correction

P324 tightens P323 supplier credit note issuance so a supplier credit cannot be generated merely because a purchase GRN line exists. Every credit allocation must also identify the corresponding P320 supplier-return receipt line, where the supplier has accepted the returned quantity. The return item variant must match the original GRN matched item, the supplier must match the invoice supplier, and cumulative credits cannot exceed the supplier-accepted return quantity. The receipt evidence ID is retained on immutable credit-note line records under a tenant-composite foreign key.

API allocation now requires `matchId`, `supplierReturnReceiptLineId`, and `quantity`. Existing posted invoice and supplier-return evidence remain immutable. Runtime database/build/test acceptance remains user-deferred.

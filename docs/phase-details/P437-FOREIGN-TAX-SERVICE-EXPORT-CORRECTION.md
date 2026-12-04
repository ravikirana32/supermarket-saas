# P437 — P436 foreign tax service export correction

## Delivered
- Exported the shared ForeignTaxInput type consumed by the supplier portal service.
- Added the foreign TIN encryption, create/upsert, masked list and maker-checker review service functions required by the P436 routes and portal.
- Corrected the GAP-204 register text so P436-delivered foreign tax identity is no longer listed as an outstanding gap.

## Validation
- Verified source presence and cross-module import references through GitHub file reads.
- No TypeScript build or runtime test was executed; local validation remains owner-deferred.

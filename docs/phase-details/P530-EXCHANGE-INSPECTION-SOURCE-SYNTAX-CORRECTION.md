# P530 — Exchange inspection source syntax correction

## Delivered
- Corrected two literal escaped newline sequences introduced in the P529 inspection service so the restock-location and disposal-location guards are valid TypeScript source statements.
- Preserved the P529 location-bound idempotency fingerprint and tenant-scoped location/batch persistence.

## Validation
- Source text was inspected and the two literal sequences were replaced with actual line breaks.
- No TypeScript build or test execution is claimed.
- GAP-211 remains PARTIAL; actual stock movements and exchange return COGS accounting remain open.

# P363 — GST outward sales register

## Objective
Provide finance users with a traceable, line-level outward sales register for GST reconciliation without representing the export as a statutory return or filing.

## Delivered
- Added `gst-sales-register` to the accounting export pack contract.
- POS source includes posted, partially refunded and refunded bills, with original posted invoice date/status and immutable line tax snapshots.
- Ecommerce source includes completed paid/refunded orders, with merchandise lines and buyer/store/channel references.
- Delivery-service taxable value and CGST/SGST/IGST/cess are emitted as a distinct delivery line from the persisted order tax snapshot.
- Date range remains capped at 366 days and output at 50,000 rows. CSV formula injection protection, SHA-256 digest, export run audit and existing finance journal-read permission/recent-MFA controls are reused.
- Added a forward migration and rollback to extend the audited export pack allow-list.

## Boundaries
- This is a sales register, not a GSTR-1 return, statutory filing or tax/legal certification.
- It does not yet generate credit-note/return-adjustment files, HSN/SAC statutory summaries or e-invoice/e-way bill submissions. GAP-213 remains PARTIAL.
- Local PostgreSQL migration/rollback, RLS, build/typecheck, automated tests and browser acceptance remain owner-deferred.

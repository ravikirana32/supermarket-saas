# P308 — Customer Proof of Delivery and Delivery Issue Resolution

## Source implementation
- Added a customer-owned delivery evidence endpoint returning OTP-verified recipient name, signature, proof timestamp, driver display name and photo-availability metadata. Existing private photo endpoint remains the binary photo source.
- Added an idempotent customer delivery-issue intake workflow with categories for non-receipt, damage, missing items, wrong recipient, late delivery and other issues.
- Added a tenant-scoped, forced-RLS dispute table with payload-hash idempotency protection.
- Added Store Admin delivery issue queue, status review and mandatory resolution/rejection notes. All operations reuse the existing store-scoped delivery permission.

## Gap status
- GAP-195 advances OPEN → PARTIAL: OTP-verified photo/signature/timestamp evidence already exists; P308 exposes customer evidence and adds a delivery-specific dispute workflow. Physical device, notification and end-to-end acceptance remain deferred.

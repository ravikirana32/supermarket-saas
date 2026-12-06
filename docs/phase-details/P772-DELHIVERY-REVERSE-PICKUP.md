# P772 — Delhivery reverse pickup for approved customer returns

## Goal
Close the forward-delivery to customer-return logistics loop with native Delhivery reverse pickup, separate return-shipment records, scan tracking, customer visibility and Store Admin return inspection controls.

## Implemented source scope
- Extends the native Delhivery B2C manifest contract with `payment_mode=Pickup` and `package_type=Pickup`; reverse pickup does not reuse the forward pickup-request endpoint.
- Adds a tenant/store-scoped reverse shipment ledger with package snapshots, idempotency fingerprint, provider order/AWB identity, immutable event history, RLS and rollback.
- Books reverse pickups only for approved return requests with verified original delivery proof and a pickup-serviceable customer PIN.
- Builds the reverse manifest from the original return-line snapshots, HSN, tax-inclusive returned value, customer pickup address and the registered Delhivery warehouse.
- Prevents duplicate reverse manifests after ambiguous provider outcomes; pre-dispatch failures can be safely resumed with the same package fingerprint.
- Routes Delhivery scan-push webhooks to the reverse-pickup ledger before the forward-shipment handler and supports explicit tracking refresh.
- Blocks return inspection completion until a booked reverse pickup reaches a delivered-to-warehouse/DTO terminal state. Manual returns without a reverse shipment remain supported.
- Adds Store Admin return approval, reverse-pickup booking, tracking and item inspection controls; customer mobile and storefront order details show reverse AWB/status; Superadmin carrier operations reports reverse-pickup health.
- Updates the Delhivery runbook, phase tracker, roadmap and master gap register.

## Safety and operational rules
- The return pickup location must be the exact warehouse name registered with Delhivery.
- Delhivery pickup serviceability is checked for the customer's original delivery PIN before manifesting the reverse shipment.
- Return shipment creation is idempotent by tenant/return request/carrier and request fingerprint.
- If the provider request may have been accepted but the AWB response was not persisted, the record stays `outcome_unknown`; it must not be blindly re-manifested.
- A reverse pickup scan is not proof of inspection, restock, disposal or refund completion.

## Validation boundary
Source tests are authored but not executed. TypeScript builds, migration/RLS verification, Store Admin/browser/customer-mobile acceptance, Delhivery staging reverse-pickup tests, webhook replay and physical return UAT remain owner-deferred. No production certification is claimed.

## Next phase
P773 should address remaining carrier settlement/reconciliation coverage and/or additional named carrier integrations based on the updated GAP-196 register.

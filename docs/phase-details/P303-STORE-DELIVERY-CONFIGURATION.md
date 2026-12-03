# P303 — Store Delivery Configuration Workspace

## Source implementation
- Added Store Admin delivery profile management for service enablement, base/per-kilometre fees, free-delivery threshold, maximum distance, COD, slot requirement, slot duration/capacity, preparation time and delivery tax-code reference.
- Added create/edit/enable/disable workflows for service zones using city, postal-code and circular-radius criteria, with client-side form state mapped to the existing strict API schema.
- Added delivery-slot generation, bounded date-range listing and slot closure controls.
- Integrated the workspace into the existing Store Admin Delivery Dispatch view. Existing dispatch board, driver assignment, route preview and delivery status transitions remain available.
- Reused the existing tenant/store scoped `delivery.manage` APIs; no new permission bypass or schema migration was introduced.

## Remaining scope
- GAP-191 advances OPEN → PARTIAL. Driver onboarding/availability scheduling, polygon geofences, dynamic routing, shift calendars, automated notifications and carrier operations remain separate work items.
- Builds, tests and browser acceptance remain deferred to the user's local validation window.

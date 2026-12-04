# P390 — Supplier TDS PAN-policy regression hardening

## Delivered
- Corrected the PAN-profile lookup template literals introduced by P388 so the finance governance and payment approval TypeScript sources contain valid SQL template strings.
- Payment approval now clears all client-supplied TDS base/rate/account/certificate/snapshot fields before server-side rule evaluation. The selected tenant rule and finance-reviewed PAN profile are the only sources for calculated withholding.
- If no TDS rule is selected, the request carries zero TDS rather than accepting client-authored withholding values. If a rule is selected, P388's PAN policy, no-PAN rate and certificate gates compute the authoritative snapshot.

## Acceptance
- Added focused P390 source regression tests; authored but not executed here.
- Local TypeScript/build and payment API acceptance remain owner-deferred.

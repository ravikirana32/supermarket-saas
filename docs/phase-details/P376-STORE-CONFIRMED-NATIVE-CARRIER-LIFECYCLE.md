# P376 — Store-confirmed native lifecycle for multi-pickup carrier deliveries

## Delivered
- Added an MFA-protected Store Admin action to apply verified external carrier pickup and in-transit states to the native tenant delivery lifecycle.
- The operation is tenant/store/delivery scoped and requires a linked consolidated carrier run, tracking code and matching external carrier state.
- Store staff must first transition the commerce order to out_for_delivery. The first native transition can then move queued/assigned/accepted to picked_up; in_transit can only follow picked_up.
- Carrier-reported delivered remains awaiting_recipient_proof and is never promoted to native delivered. The existing OTP/signature/photo proof workflow remains the only delivery completion path.
- Added one-time append-only transition evidence with tenant RLS, carrier run/status/tracking snapshot, actor, timestamp and optional note.
- Native status changes emit existing delivery events and customer notifications.

## API
POST /stores/:storeId/delivery/:deliveryId/external-carrier/native-transition
Body: { status: "picked_up" | "in_transit", note?: string | null }
Requires delivery.manage permission and recent MFA.

## Boundaries
- Carrier webhook updates remain external observations until a store user explicitly confirms the native hand-off.
- Carrier delivery claims do not bypass recipient proof. Named carrier certification and automated exception handling remain open.
- Local TypeScript/build, migration/RLS, concurrency, API and browser acceptance remain owner-deferred.

## Acceptance
- Added delivery native-carrier hand-off source contract tests; authored but not executed here.

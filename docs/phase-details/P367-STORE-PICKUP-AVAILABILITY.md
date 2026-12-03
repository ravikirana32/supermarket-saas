# P367 — Store pickup slot availability and booking preflight

## Delivered
- Stores can publish dated pickup windows with start/end times and capacity, cancel unused windows, and list upcoming windows.
- Marketplace pickup availability API returns each child store's published windows and remaining capacity.
- Parent pickup-plan creation now requires the chosen window to match an active store-published window; ad-hoc arbitrary times are rejected.
- Store windows are tenant-scoped under RLS and store permission/MFA protected for writes.

## Boundaries
- Atomic capacity reservation and release on parent-plan creation/cancellation are the next phase; this phase exposes capacity but does not yet decrement it.
- Customer mobile slot selection and store scheduling UI remain follow-up work.
- Local migration/RLS, concurrent booking, browser/device, build/typecheck/tests remain owner-deferred.

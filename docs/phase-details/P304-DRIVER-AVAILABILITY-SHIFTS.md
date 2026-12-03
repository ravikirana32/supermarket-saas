# P304 — Driver Availability and Shift Scheduling

## Source implementation
- Added tenant/store-scoped driver availability windows with available/unavailable states, notes, active store-member ownership, future-only start, maximum 24-hour duration and overlap prevention under a per-driver transaction lock.
- Added Store Admin APIs to list availability over a date range, create shift/leave windows and change window availability.
- Driver assignment checks the delivery slot time (or current time when no slot exists) against the driver's availability schedule. Drivers without configured schedules retain legacy assignment behavior during rollout.
- Added driver schedule controls to the Store Admin delivery setup workspace.

## Acceptance boundaries
- GAP-192 advances with explicit shift/availability management; onboarding and device acceptance remain separate.
- Migration/rollback, PostgreSQL RLS/concurrency, typecheck/build, automated tests and browser/mobile acceptance remain deferred to the user's local validation window.

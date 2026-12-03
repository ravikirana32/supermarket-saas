# P315 — Recurring driver shift templates

## Scope
- Add tenant/store/driver-scoped weekly shift templates with weekday, local start/end, IANA timezone and effective date range.
- Validate driver onboarding, timezone names, weekday/time values and overlapping active templates.
- Generate availability windows for a bounded date range using PostgreSQL timezone conversion, including overnight shifts.
- Preserve manual availability windows and skip conflicts; unique template/date keys make repeated generation idempotent.
- Pause/resume templates without mutating historical generated shifts. Report generated, replayed, overlap-skipped and DST-invalid occurrences.

## Deferred acceptance
- DST edge-case and PostgreSQL timezone behavior, migration/rollback, RLS/concurrency, build/typecheck, automated tests and driver mobile/browser acceptance remain deferred.

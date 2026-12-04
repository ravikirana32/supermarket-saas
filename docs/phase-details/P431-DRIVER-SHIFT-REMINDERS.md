# P431 — Automated driver shift reminders

## Delivered
- Added durable `shift_24h` and `shift_2h` reminder jobs for active generated driver availability windows.
- Added tenant-scoped worker processing with bounded batches and `FOR UPDATE SKIP LOCKED`.
- Driver reminders are queued to the identity notification outbox with an idempotency key per availability window/reminder/channel and include driver/store identity and shift times.
- Windows whose driver has no email address are marked skipped; the worker command is `pnpm --dir backend/api delivery:driver-shift-reminder-worker`.

## Remaining
- GAP-191 remains PARTIAL for broader operational acceptance.
- Migration/RLS, worker scheduling, email provider delivery, API/build and mobile/browser acceptance remain owner-deferred.

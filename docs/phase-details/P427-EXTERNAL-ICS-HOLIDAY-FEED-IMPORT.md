# P427 — External ICS holiday-provider feed import

## Delivered
- Added `POST /stores/:storeId/delivery/blackout-dates/import-feed` using provider codes configured in `DELIVERY_HOLIDAY_FEEDS_JSON`; the caller cannot supply an arbitrary URL.
- Fetch requires HTTPS and rejects IP literals, localhost/local hosts, credentials, nonstandard ports and redirects. It uses a 10-second timeout and caps response size at 1 MiB.
- Parses unfolded ICS VEVENTs with all-day DTSTART/DTEND, supports multi-day exclusive end dates, filters a bounded two-year date range and merges duplicate date summaries.
- Timed events are skipped; imported all-day closures reuse the existing tenant-scoped, idempotent full-day blackout import and conflict checks.

## Remaining
- Provider configuration/operations and local DNS/network, API/build, migration/RLS and browser acceptance remain owner-deferred.

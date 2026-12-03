# P362 — Accounting export audit history and query correction

- Corrected the trial-balance export aggregation so only posted journal lines inside the requested date range contribute to account balances.
- Added a tenant-scoped export history endpoint exposing pack, format, date range, row count, SHA-256, creator and creation time.
- Export audit history is read-only through the existing finance journal-read permission; the audit table remains append-only.
- Build/typecheck, migration, sample Tally/Zoho import and download acceptance remain owner-deferred.

# P348 — Bind TDS rule snapshots to maker-checker payments

- Supplier payment requests can select an effective-dated TDS rule. The server derives the section, rate, incremental annual threshold-adjusted base, TDS amount and liability account; client-supplied TDS values are replaced for rule-backed requests.
- Supplier-row locking serializes annual threshold calculations across concurrent payment requests.
- Approved postings persist the selected rule ID and calculation snapshot alongside the supplier payment.
- Existing manual TDS requests remain supported for compatibility.
- Lower/nil deduction certificates, PAN/taxpayer classification, section-specific threshold aggregation and statutory reporting remain outstanding; GAP-204 remains PARTIAL.
- Local migration, RLS, concurrency, build/typecheck, tests and browser acceptance remain owner-deferred.

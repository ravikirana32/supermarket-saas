# P336 — Supplier debit-note claim line allocation correction

P336 changes debit-note claim cumulative value caps from per-GRN-match to per-original-invoice-line, so split receipts cannot produce claims greater than the original invoice line value. GST is allocated by cumulative rounding deltas across all non-rejected claims for that invoice line, preventing repeated small claims from accumulating tax rounding beyond the source invoice tax.

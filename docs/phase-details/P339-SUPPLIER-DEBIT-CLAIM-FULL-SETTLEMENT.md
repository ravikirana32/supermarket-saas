# P339 — Supplier debit claim full-settlement transition

Corrects the P338 database transition guard to allow an acknowledged claim to move directly to settled when a single incoming supplier credit note covers the full claim. Partial settlement still follows acknowledged→partially_settled→settled.

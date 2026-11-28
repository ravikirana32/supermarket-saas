# P49 — GR7-11 refund dispute deadline alert queue

P49 adds an in-app durable deadline alert workflow for provider refund disputes.

Thresholds are exclusive by alert type and idempotent per tenant/dispute/type:
- `due_72h`: deadline is within 72 hours and more than 24 hours away.
- `due_24h`: deadline is within 24 hours and not yet overdue.
- `overdue`: evidence deadline has passed.

The worker is tenant-aware and uses `withTenantTransaction` for each tenant. The API exposes alert listing and MFA-protected acknowledgement. Acknowledgement adds a timeline event and records the acknowledging operator and note.

No outbound email/SMS, provider polling, binary evidence storage or provider-native evidence submission is included. GAP-102 remains PARTIAL until those integrations and runtime acceptance are complete.

# Manual repair evidence retrieval and retention — P152

1. Confirm the configured evidence gateway and its approved retrieval/delete API contract. The current upload integration alone is insufficient.
2. Configure an approved retention policy with a documented business/legal basis; do not infer a statutory period.
3. Apply legal holds before considering deletion. Hold state blocks eligibility.
4. Run retrieval verification only through an approved provider adapter. A `verified` result requires actual returned bytes and an independent SHA-256 and size match.
5. Treat `missing`, `mismatch`, `unavailable` and `not_configured` as non-verified; investigate before relying on the evidence.
6. Deletion requires an expired retention date, no active legal hold, requester identity and two distinct approvers.
7. If the provider delete adapter is not configured, leave the request in `awaiting_provider`. Do not manually mark the object deleted.
8. Record provider request IDs and retain append-only verification/deletion audit events.

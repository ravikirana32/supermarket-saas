# P152 Delivery Report — GR-07 Evidence Retrieval and Governed Retention

- Baseline: P151 cumulative release.
- Status: source contracts and governance schema delivered; provider runtime integration pending.
- Added migration `202611270122-gr07-manual-repair-evidence-retrieval-retention.sql`.
- Added provider-neutral retrieval verification with independent SHA-256 and byte-count validation.
- Added explicit verification states for verified, missing, mismatch, unavailable and not configured.
- Added configurable retention policy records without imposing a statutory/default period.
- Added two-person deletion approval rules, legal-hold blocking, idempotent provider deletion contract and explicit `awaiting_provider` state.
- Added append-only verification and deletion event tables.
- Existing P150 upload-only gateway contract has no documented read/delete operations. P152 deliberately does not invent provider endpoints and does not claim real object retrieval/deletion.
- No evidence object is physically deleted by this phase.
- No gap status is promoted.

## Checks
- P152 contract probe: PASS (16/16).
- P152 source verifier: PASS (13/13).
- Static release preflight: PASS.
- Documentation check: PASS.

## Cumulative regression
- P145–P151 targeted regressions plus notification retry/recovery/provider/RLS contracts: 14/14 commands PASS.
- Static release preflight: PASS (118 ordered transactional migrations).
- Documentation check: PASS (197 non-empty Markdown files).

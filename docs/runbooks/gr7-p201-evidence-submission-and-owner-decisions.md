# GR-07 P201 Evidence Submission & Owner Decision Runbook

## Owner decisions
1. Review the exact scope and digest of the dependency decisions.
2. Complete a decision record using `artifacts/p201-owner-decision-record.template.json`.
3. Record the authorized owner's identity, ISO-8601 decision time, reviewed-scope SHA-256, rationale and expiry.
4. Do not mark a decision APPROVED based on an informal or inferred consent.
5. For revocation, retain who/when/why and append a new audit event; do not rewrite historical events.

## Evidence submission
1. Place the real evidence file within the release root at a safe relative path.
2. Compute its SHA-256 and exact byte count.
3. Complete `artifacts/p201-evidence-submission.template.json`.
4. Set status SUBMITTED only after the file exists; the validator recomputes its hash and byte count.
5. For replacement evidence, preserve the old record and set `supersedes` to its identifier.
6. For revocation, preserve the original and include revocation actor, timestamp and reason.

## Audit and acceptance
- Run `node scripts/p201-remediation-audit.mjs <release-root>`.
- Run `node scripts/verify-p201-remediation.mjs <release-root>`.
- Run P200/P199/P198 regression checks.
- P201 is a source-level intake and validation framework. Its JSON records do not authenticate users, provide cryptographic signatures or replace protected storage.
- Release readiness remains BLOCKED until all P200 and P201 decision/evidence requirements are actually satisfied and independently reviewed.

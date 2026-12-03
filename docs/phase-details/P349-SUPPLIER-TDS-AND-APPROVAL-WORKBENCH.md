# P349 — Store Admin supplier TDS and payment approval workbench

- Added the Accounting workspace's supplier payment maker-checker queue with approve/reject actions and required reviewer notes; the API enforces recent MFA and distinct-user review.
- Added effective-dated TDS rule creation/listing UI. Payment initiation can select a configured rule UUID; the server computes withholding and the approved payment records its rule snapshot.
- Corrected threshold-exempt rule-backed payments so zero taxable base does not send contradictory section/rate metadata.
- Corrected payment approval idempotency to fingerprint the original maker request before server-side rule enrichment, preserving exact request replay.
- Existing manual TDS remains available. Local migration/build/typecheck/test/browser/MFA/role acceptance remains owner-deferred.

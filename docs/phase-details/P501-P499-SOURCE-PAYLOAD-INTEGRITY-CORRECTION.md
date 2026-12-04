# P501 — P499/P500 source payload integrity correction

## Delivered
- Repointed the P499 retry migration, rollback, evidence submission service, RefundDisputes UI and regression contract to their verified original source blobs.
- Corrects the earlier P499/P500 tree entries, which still stored SHA strings as literal file contents.
- The original migration blob was checked directly and contains SQL source text.
- This phase supersedes the inaccurate P500 claim that the files had already been restored.

## Validation
- Post-commit file-content verification required for all five paths.
- P499 regression contract remains authored, not executed.
- Migration/rollback, PostgreSQL/RLS/concurrency, provider sandbox, API/build/browser acceptance remain owner-deferred.
- GAP-102 remains PARTIAL.

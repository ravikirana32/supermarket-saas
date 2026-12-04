# P542 — Exchange accounting orchestration source-integrity repair

## Delivered
- Restored the full finance service source after P541's GitHub tree entry accidentally contained a blob identifier as file content instead of the service body.
- Restored the existing finance service implementation intact and added the P541 orchestration implementation to the real source file.
- Added an explicit source-size/content regression assertion so a short blob-reference placeholder cannot pass as the service module.
- Preserved the P541 route, migration, rollback and orchestration contract.

## Validation
- GitHub source content and commit tree will be checked after commit.
- Regression contract authored, not executed.
- TypeScript/build, migration, PostgreSQL/RLS and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.

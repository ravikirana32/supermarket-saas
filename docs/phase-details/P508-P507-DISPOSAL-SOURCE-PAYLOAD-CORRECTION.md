# P508 — P507 disposal accounting source payload correction

## Delivered
- Restored the verified original P507 finance service source blob.
- Restored the verified original P507 disposal-loss regression contract source blob.
- Corrects the P507 tree entries that had stored blob SHA text as file contents.
- No functional logic change; this phase repairs the Git tree source payloads.

## Validation
- Original blobs were fetched directly and confirmed to contain TypeScript service and Node test source.
- Post-commit file contents must be verified.
- P507 contract remains authored, not executed; PostgreSQL/RLS/finance/build/POS acceptance remains owner-deferred.

# P504 — P503 Superadmin source payload correction

## Delivered
- Restored the full Superadmin chargeback integrity panel source from its verified original blob.
- Restored the full P503 UI regression contract source from its verified original blob.
- Corrects P503 tree entries that had stored SHA text as file content.
- Backend P502 chargeback integrity service and route are unchanged.

## Validation
- Post-commit verification of complete UI and contract content is required.
- Regression contract remains authored, not executed.
- Browser/build/API/PostgreSQL/finance acceptance remain owner-deferred.

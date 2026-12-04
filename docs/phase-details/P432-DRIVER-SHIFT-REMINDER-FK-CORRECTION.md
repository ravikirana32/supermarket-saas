# P432 — Driver shift reminder foreign-key migration correction

## Delivered
- Added the composite `(id, tenant_id)` unique key to `delivery.driver_availability_windows` before creating the reminder-job table that references it.
- Updated rollback to remove the added unique constraint after dropping the reminder table.
- Added a migration-order regression contract.

## Validation
- Contract authored but not executed. PostgreSQL migration/rollback and RLS acceptance remain owner-deferred.

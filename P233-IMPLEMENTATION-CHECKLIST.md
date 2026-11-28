# P233 Implementation Checklist

- [x] Create unique source sentinel table/row.
- [x] Encrypt a PostgreSQL custom-format dump.
- [x] Restore to a separate loopback disposable database.
- [x] Verify sentinel data after restore.
- [x] Require explicit backup and restore approvals.
- [x] Clean up temporary data and backup artifacts.
- [x] Replace CI backup/restore steps with round-trip acceptance.
- [ ] Execute against disposable PostgreSQL in CI.

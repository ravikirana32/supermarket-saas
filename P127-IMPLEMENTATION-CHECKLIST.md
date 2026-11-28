# P127 Implementation Checklist

- [x] Migration 099: persistent worker heartbeat schema.
- [x] Migration 099: persistent health findings and acknowledgement evidence.
- [x] Worker start, periodic heartbeat and final status persistence.
- [x] Last-successful-run persistence.
- [x] Health classification and bounded configurable thresholds.
- [x] Scheduled health monitor command.
- [x] Finding de-duplication and automatic resolution after recovery.
- [x] Permission-protected health API.
- [x] Recent-MFA and permission-protected finding acknowledgement.
- [x] Audit event for finding acknowledgement.
- [x] Superadmin health and findings UI.
- [x] Environment example and operator runbook.
- [x] P127 contract/source probes and P114–P126 regression checks.
- [ ] Apply/rollback migration against PostgreSQL.
- [ ] Execute monitor against seeded health states and concurrency scenarios.
- [ ] Validate API authorization/MFA/audit against live database.
- [ ] Configure deployed one-minute scheduler and process supervisor.
- [ ] Full dependency-backed build and browser E2E.

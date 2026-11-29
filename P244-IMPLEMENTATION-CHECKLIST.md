# P244 Checklist
- [x] Verify encrypted backup envelope header.
- [x] Verify sidecar SHA-256 against backup bytes.
- [x] Require regular file and restrictive permissions.
- [x] Add tamper/truncation/missing-sidecar tests.
- [x] Wire verification into backup/restore CI flow.
- [ ] Execute PostgreSQL backup, authenticated restore and data reconciliation.
- [ ] Verify offsite retention and recovery-point objectives.

# P537 Implementation Checklist

- [x] Assign carrier and tracking identity after inventory issue.
- [x] Enforce tenant-unique tracking identity.
- [x] Route existing carrier webhook updates to exchange fulfilments.
- [x] Add constrained carrier status transitions and immutable event evidence.
- [x] Require recipient proof after carrier reports delivered.
- [x] Add MFA-protected store tracking assignment endpoint.
- [x] Add source contract and update roadmap/gap register.
- [ ] Execute carrier webhook replay, PostgreSQL/RLS, build and browser/store acceptance.
- [ ] Add carrier booking and recipient proof integration.

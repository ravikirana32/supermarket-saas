# P173 Implementation Checklist

- [x] Verify P172 archive and SHA sidecar.
- [x] Add dedicated disposable PostgreSQL/PostGIS and Redis compose project.
- [x] Bind services to loopback-only dedicated ports.
- [x] Add unique named volume isolated from standard stack.
- [x] Require injected password and explicit opt-in.
- [x] Add start/status/stop provisioner without volume deletion.
- [x] Add guarded live acceptance runner delegating to P172/P171.
- [x] Add sanitized evidence output.
- [x] Gate P168/P169 live tests on P172 readiness and all five P169 sessions.
- [x] Add phase docs and operator runbook.
- [ ] Execute Docker provisioning in Docker-capable environment.
- [ ] Apply migrations only to isolated P173 database.
- [ ] Start API and pass P172 readiness.
- [ ] Execute P168/P169 live integration acceptance.
- [ ] Reconcile gap register from actual results.

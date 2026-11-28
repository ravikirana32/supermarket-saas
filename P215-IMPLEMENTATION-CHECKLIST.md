# P215 Checklist

- [x] Persist provider preflight denials before returning errors.
- [x] Store sanitized denial identity and reason under tenant scope.
- [x] Enforce forced RLS and append-only evidence.
- [x] Include DENIED events in existing operation history API.
- [x] Test denial persistence, failed operations and history union.
- [x] Add six worker/service gate-wiring contract tests.
- [x] Hold dispute poll gate through complete response read/validation.
- [ ] Apply migration and execute RLS/concurrency tests.
- [ ] Execute adapter/worker tests and builds.
- [ ] Complete provider sandbox acceptance.

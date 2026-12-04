# P505 Implementation Checklist

- [x] Add explicit per-submission retry route.
- [x] Require exact stored submission ID and current evidence fingerprint match.
- [x] Enforce due-time and ten-attempt guard in service.
- [x] Gate UI retry by failed status, due time and attempt count.
- [x] Preserve recent-MFA and provider evidence submit permission.
- [x] Keep ambiguous/in-progress outcomes reconciliation-only.
- [x] Add helper/API regression contracts and update roadmap/gap register.
- [ ] Execute contracts, PostgreSQL/RLS/concurrency, provider sandbox, API/build/browser acceptance locally.

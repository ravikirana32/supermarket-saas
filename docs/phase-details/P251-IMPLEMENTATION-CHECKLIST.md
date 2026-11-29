# P251 Implementation Checklist

- [x] Add workspace and lockfile foundation preflight.
- [x] Validate Node and pnpm toolchain pins.
- [x] Validate all discovered workspace manifests and lockfile importers.
- [x] Reuse ordered migration integrity inventory.
- [x] Add contract tests for pass and failure cases.
- [x] Wire tests and strict evidence generation into CI.
- [x] Add phase report and update roadmap/tracker.
- [ ] Generate and review the real lockfile candidate from GitHub Actions.
- [ ] Commit the reviewed pnpm-lock.yaml.
- [ ] Execute frozen install and review CI logs.
- [ ] Execute PostgreSQL apply/verify/rollback and RLS acceptance.

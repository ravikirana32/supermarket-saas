# P236 Implementation Checklist

- [x] Inspect P235 main and confirm lockfile absence.
- [x] Add deterministic workspace manifest discovery and SHA-256 fingerprint.
- [x] Validate pnpm pin, duplicate package names and workspace dependency references.
- [x] Report lockfile presence/checksum without fabricating it.
- [x] Add isolated Node test fixtures.
- [ ] Execute tests on an available Node 22 runner.
- [ ] Generate, review and commit the real pnpm-lock.yaml in a network-enabled environment.
- [ ] Verify pnpm install --frozen-lockfile across all workspaces.
- [ ] Complete dependent PostgreSQL/API/frontend runtime validation.

Unchecked items are explicit acceptance gates, not claims of completion.

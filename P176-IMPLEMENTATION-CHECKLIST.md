# P176 Implementation Checklist

- [x] Verify P175 cumulative archive checksum and CRC before extraction.
- [x] Add approved-registry lockfile audit.
- [x] Reject insecure/credential-bearing registry URLs and lockfile credential indicators.
- [x] Record lockfile SHA-256 evidence.
- [x] Add explicitly gated frozen install with pinned pnpm and lifecycle scripts disabled.
- [x] Add source contract verifier and package scripts.
- [x] Update roadmap, tracker, gap register and runbooks.
- [ ] Generate lockfile after owner-approved registry/network access.
- [ ] Human-review package resolution, peer metadata, integrity, licensing and advisories.
- [ ] Execute frozen install and workspace builds/typechecks.
- [ ] Execute disposable PostgreSQL/API/browser acceptance when tools and fixtures are available.

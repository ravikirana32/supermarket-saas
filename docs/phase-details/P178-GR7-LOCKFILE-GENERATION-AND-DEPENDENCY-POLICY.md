# P178 — GR-07 Approved Lockfile Generation Gate & Dependency Policy Audit

**Status:** offline dependency policy audit and gated lockfile generator delivered; registry resolution remains BLOCKED pending explicit owner approval.

## Scope delivered
- Added an offline inventory of dependency declarations across workspace package manifests.
- Reports shared dependency declarations, exact vs ranged declaration counts, and differing version specifications.
- Added a gated lockfile generator requiring both `P178_LOCKFILE_GENERATION=1` and `P178_REGISTRY_APPROVED=1`.
- Requires a credential-free HTTPS registry origin, pinned Corepack pnpm 10.0.0, and no pre-existing lockfile.
- Runs P177 workspace graph audit and P178 dependency policy audit before resolution.
- Generates lockfile only (`--lockfile-only`) with lifecycle scripts disabled, then runs P176 registry/credential/format audit.
- Records lockfile SHA-256 and sanitized generation metadata if generation is attempted.

## Offline audit evidence
- Package manifests: 6
- Distinct dependency names: 33
- Shared dependency names: 8
- Shared dependencies with differing declared specs: 5
- Exact declarations: 2
- Ranged/non-exact declarations: 51
- Advisory findings: 56
- Structural errors: 0

### Shared dependency specification differences requiring review
- `@types/react`: `^18.3.12`, `^18.3.18`, `~18.3.12`
- `@types/react-dom`: `^18.3.1`, `^18.3.5`
- `react`: `18.3.1`, `^18.3.1`
- `typescript`: `^5.7.0`, `^5.7.2`, `~5.3.3`
- `vite`: `^6.0.1`, `^6.0.5`

These are manifest-level declarations, not proof of incompatible resolved packages. The reviewed lockfile and builds must establish actual compatibility. React Native currently declares `typescript` as `~5.3.3`, while other workspace packages declare TypeScript 5.7 ranges; this should be reviewed as part of the package-specific toolchain policy rather than automatically normalized.

## Safety and limits
- No registry/network access was attempted because no explicit approval was supplied.
- No lockfile was generated, installed or fabricated.
- No package build/typecheck, database migration, API acceptance or browser acceptance was run.
- The audit is advisory: it does not evaluate semver range intersections, vulnerability advisories, license policy, package provenance or resolved dependency trees.
- No dependency versions were changed automatically.

## Verification
- P178 source verifier: 14/14 PASS.
- P177 source verifier: 11/11 PASS.
- P176 source verifier: 12/12 PASS.
- P175 source verifier: 13/13 PASS.
- P177 workspace graph audit: PASS.
- P178 dependency policy audit: PASS.
- P175 manifest audit: BLOCKED as expected because `pnpm-lock.yaml` is absent; zero structural errors.

## Gap register
No gap status changes. 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.

## Next phase — P179
After explicit owner registry/network approval, generate and review the real lockfile, reconcile shared dependency ranges, run frozen install, then build/typecheck each workspace. Do not proceed to live DB/API/browser tests until their separate safety prerequisites are met.

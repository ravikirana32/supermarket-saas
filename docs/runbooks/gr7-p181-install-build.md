# GR-07 P181 — Controlled frozen install and workspace builds

## Prerequisites
- Owner-approved registry and dependency decisions.
- Real `pnpm-lock.yaml` generated through the existing P178 opt-in flow.
- Completed `artifacts/p180-lockfile-approval-evidence.json`, with `reviewStatus: approved` and exact lockfile SHA-256.
- Node.js 22 and Corepack available; pinned package manager is pnpm 10.0.0.
- Review whether any dependency requires lifecycle scripts. P181 install disables them by default.

## Frozen install
From repository root:
```sh
P181_FROZEN_INSTALL=1 pnpm run p181:frozen-install
```
The runner checks P180 approval, lockfile digest and root package-manager pin before invoking `corepack pnpm@10.0.0 install --frozen-lockfile --ignore-scripts`. It writes `artifacts/p181-frozen-install-evidence.json`. Stop on any nonzero exit.

## Workspace builds
Only after install evidence reports `outcome: PASS`:
```sh
P181_BUILD_EXECUTION=1 pnpm run p181:workspace-builds
```
The runner verifies the current lockfile and approval evidence still match the hashes recorded during installation, then invokes the P179 sequential build runner. Results are recorded in `artifacts/p179-workspace-build-results.json` and `artifacts/p181-workspace-build-evidence.json`.

## Targets
- API: typecheck and build
- Superadmin: typecheck and build
- Storefront: build
- POS desktop: build
- Customer mobile: typecheck (tenant config generation is not a production app bundle)

## Failure handling
Do not bypass gates. Preserve command output, remediate actual failures, rerun the complete target list, and retain evidence. A partial build does not establish workspace completion. Never add credentials to source, lockfiles or evidence.

# GR-07 P180 — Lockfile approval and controlled build runbook

## A. Review before resolution
1. Review the dependency inventory and the five shared dependency differences recorded in P178.
2. Agree exact versions/ranges with the application owners; do not normalize package manifests automatically.
3. Confirm the registry endpoint and its organizational approval. Do not embed credentials in URLs, evidence, logs or committed files.
4. Copy `artifacts/p180-lockfile-approval-evidence.template.json` to `artifacts/p180-lockfile-approval-evidence.json`. Keep `reviewStatus` as `pending` until the actual lockfile is reviewed.
5. Generate the lockfile only through the existing P178 owner-approved generator, with its explicit opt-in gates and approved HTTPS registry. Do not run `pnpm install` ad hoc.

## B. Bind approval to the exact lockfile
1. Calculate SHA-256 of `pnpm-lock.yaml` after resolution.
2. Populate `lockfileSha256` with that digest and complete reviewer, timestamp, change reference, package manager, registry origin, dependency decisions, security/lifecycle/license reviews and rollback confirmation.
3. Set `reviewStatus` to `approved` only after those reviews are complete.
4. Run `pnpm run p180:lockfile-approval`. A nonzero exit or BLOCKED result means stop; do not install.
5. Any lockfile change invalidates the evidence hash and requires a new review.

## C. Frozen installation and builds
1. Use the P176/P178 controlled install gate and pnpm 10.0.0; lifecycle scripts remain disabled unless separately reviewed and approved.
2. After a successful frozen install, run `pnpm run p179:build-readiness`.
3. Run `P179_BUILD_EXECUTION=1 pnpm run p179:workspace-builds` only in an approved environment with dependencies installed.
4. Capture full command output and environment/tool versions in the release evidence. Remediate failures, rerun all targets, and do not mark a workspace complete on a partial build.
5. Targets: API typecheck/build; Superadmin typecheck/build; storefront build; POS desktop build; customer mobile typecheck. Mobile tenant config generation is not a production app bundle.

## D. Safety and current blocker
P180 does not contain a real lockfile or approved reviewer evidence. The current baseline lacks pnpm CLI, installed dependencies and approved registry evidence. Do not run network resolution or builds until the owner supplies explicit approval and the environment is prepared. Never commit secrets.

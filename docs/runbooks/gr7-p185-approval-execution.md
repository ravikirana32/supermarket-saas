# GR-07 P185 — Owner approval and build execution runbook

## 1. Review current state
Run `pnpm run p185:approval-readiness`. It is expected to report `OWNER_ACTION_REQUIRED` until human approvals and a real lockfile exist.

## 2. Complete dependency decisions
Copy `artifacts/p185-p182-dependency-approval-template.json` to `artifacts/p182-dependency-review-approval.json`. An authorized owner must:
- Fill reviewer identity, ISO-8601 review timestamp and change/ticket reference.
- For each of the five dependency drift groups, choose `align` or `retain-with-rationale`; do not use `defer` as closure.
- For `align`, select one of the currently inventoried specs and document the decision. Any actual manifest edit requires regenerating the inventory.
- For `retain-with-rationale`, include workspace-specific rationale for all affected declarations.
- Set `reviewStatus` to `approved` only after the decisions are actually authorized.
- Preserve both inventory digest bindings.
Run `pnpm run p182:validate-dependency-review`; it must PASS.

## 3. Registry authorization and lockfile
Only after explicit registry authorization, run the P178 generator with the required opt-in flags and a credential-free HTTPS registry origin. It is network-capable and intentionally not run by P185. Review its generated lockfile and structural audit.

## 4. Lockfile approval
Copy `artifacts/p185-p180-lockfile-approval-template.json` to `artifacts/p180-lockfile-approval-evidence.json`. Fill reviewer, timestamp, change reference, approved registry origin and exact lockfile SHA-256. Complete the security, lifecycle-script, license and rollback review; only then set all confirmation fields true and reviewStatus to approved. Run `pnpm run p180:validate-lockfile-approval`; it must PASS.

## 5. Installation and builds
Run P183 readiness. Only if all blockers are cleared, run P181 frozen installation with explicit opt-in. Lifecycle scripts remain disabled. After successful install evidence, run the P181 workspace build gate. Review all workspace results; fix failures rather than suppressing them.

Never commit registry credentials, tokens or passwords. Do not hand-edit approval hashes or claim approvals that were not completed.

# GR-07 P183 — Installation readiness runbook

Run the offline readiness audit:
```sh
pnpm run p183:readiness
```
It writes `artifacts/p183-installation-readiness.json` and exits 2 if any blocking prerequisite is absent. It does not access the registry or install dependencies.

## Required order
1. Complete the P182 review file `artifacts/p182-dependency-review-approval.json`. All five drift decisions need an action and rationale; `retain-with-rationale` requires per-workspace rationale. `defer` intentionally blocks.
2. If dependency manifests change, regenerate the P182 inventory and complete a fresh approval against its new hashes.
3. Generate the actual lockfile using the P178 owner-approved generator and complete P180 lockfile approval evidence against its exact SHA-256.
4. Run the P183 readiness audit again.
5. Run P181 frozen installation only after P180 and P182 validators pass. Installation runs with lifecycle scripts disabled.
6. Run the P181 workspace build gate only after successful install evidence exists and still matches the lockfile/approval hashes.

Do not bypass any gate. Do not store credentials in evidence. The readiness report does not claim security, license or peer dependency approval; those require a real lockfile and package metadata review.

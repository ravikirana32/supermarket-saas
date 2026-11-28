# P170 — GR-07 Superadmin Browser Acceptance

P170 adds a dedicated Superadmin UI acceptance contract and operator runbook for the existing evidence-provider governance panel.

## Delivered
- UI contract tests verify that the panel is mounted under the provider-governance tab.
- Tests cover registry refresh, encoded audit lookup, dossier submission, opaque credential references, sandbox certificate digest, dual-control decision, explicit rotation/revocation confirmations, audit history rendering, MFA messaging and production-disabled messaging.
- Added a standalone verifier and root/Superadmin package scripts.
- Added browser acceptance instructions for two distinct platform identities and a disposable environment.

## Verification boundary
The UI contract suite executes without React/Vite dependencies by inspecting the source contract. It does not render a browser or make API requests. No Playwright/browser runtime, Superadmin build, PostgreSQL or API acceptance is claimed unless separately executed with installed dependencies and a disposable environment.

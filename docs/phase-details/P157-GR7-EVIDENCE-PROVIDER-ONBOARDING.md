# P157 — GR-07 Evidence Provider Onboarding & Certification Readiness

Date: 2026-11-27

## Objective
Create a provider-neutral onboarding gate that validates an actual provider dossier before any sandbox certification is attempted. This phase does not choose a provider or fabricate its API.

## Delivered
- Provider dossier validator for provider identity, HTTPS documentation/API/sandbox URLs, external secret reference, documented authentication, health/upload/retrieve/delete operations, deletion idempotency and sandbox isolation evidence.
- Production enablement is explicitly rejected during onboarding; validator always returns `eligibleForProduction: false`.
- Secret references are validated as references only and are never resolved or logged.
- Added contract probe, source integration verifier, package commands and release-preflight checks.
- Added runbook and updated roadmap, tracker and master gap register.

## Safety boundary
A complete dossier reaches `ready_for_security_review`, not production-ready. Real provider sandbox certification still requires an approved provider, review of its official documentation, configured secret manager, isolated sandbox account, and execution of P156 against that provider. No live network or object operation is claimed.

## Validation
The P157 contract probe covers positive dossier readiness and rejection of insecure URLs, inline credentials, missing operations, missing idempotency evidence and production enablement. Source-level checks do not replace live provider, PostgreSQL, API, MFA/RBAC or browser acceptance.

## Gap accounting
No gap status promotion. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL.

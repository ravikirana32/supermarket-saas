# P220 Final Provider Governance Release Gate

Run from repository root:

```bash
node scripts/p220-provider-governance-release-gate.mjs
node --test scripts/p220-provider-governance-release-gate.test.mjs
```

A PASS from the structural gate only confirms expected source surfaces exist. It does not mean runtime acceptance passed. The report intentionally sets runtimeAcceptance=NOT_EXECUTED, productionEnablement=DISABLED and releaseDecision=NOT_APPROVED.

Before any production launch:
- Apply and verify migrations P208-P219.
- Run API unit tests and TypeScript builds.
- Execute P213 and P218 disposable PostgreSQL integration suites.
- Verify real P210 API workflows and role/tenant RLS.
- Certify each provider in sandbox; validate endpoint origin, credentials, operation correlation, circuit transitions and failure outcomes.
- Confirm current worker heartbeats, zero high/critical unresolved incidents, and a sandbox readiness status.
- Obtain independent security, compliance and operational approvals.

Never remove the P208 production_enabled=false constraint or bypass P212/P214 gates to force a provider online. Production activation requires a separate reviewed release phase and explicit approval.

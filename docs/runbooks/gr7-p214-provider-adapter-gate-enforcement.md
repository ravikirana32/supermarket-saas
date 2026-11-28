# P214 Provider Adapter Gate Runbook

Every refund/payment provider adapter call must receive an executor from createProviderOperationExecutor. The P212-backed executor binds tenant, provider, actor, action and endpoint origin, and holds provider registry, emergency-control and applicable break-glass locks through the operation callback.

Before enabling workers:
- Verify ACTIVE provider registration, current sandbox certification and secret-manager reference.
- Verify endpoint origin matches the registered origin.
- Run adapter tests, worker typechecks/builds and the P213 disposable PostgreSQL race suite.
- Exercise emergency disable/re-enable and break-glass revocation while sandbox I/O is in flight.
- Confirm success, timeout, rejection and ambiguous outcomes in operation history.
- Review injected provider runtime implementations and non-HTTP transports.

Missing executor, registry, active status or endpoint match must fail before provider network I/O. Never use a no-op gate in production.

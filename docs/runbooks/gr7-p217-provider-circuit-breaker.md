# P217 Provider Circuit Breaker Runbook

Defaults: 5 failures in a 5-minute window opens the circuit for 60 seconds. A successful half-open probe closes it; a failed half-open probe reopens it for a longer cooldown. The repository serializes half-open probe ownership using the tenant/provider circuit-state row.

- Apply migration 202611280136 and verify forced RLS for the runtime role.
- Observe circuit state and append-only circuit events by tenant/provider.
- Inject sandbox timeout and connection-reset failures; confirm the threshold opens the circuit.
- While OPEN, confirm adapter calls return PROVIDER_CIRCUIT_OPEN, a DENIED operation-history record is written, and no provider fetch occurs.
- After cooldown, run concurrent probes; only one may reach the provider.
- Confirm success closes the circuit and clears failure counters.
- Do not manually reset state to bypass emergency controls or provider certification.

# P26 Implementation Checklist

- [x] Preserve P25 cumulative baseline and documentation
- [x] Add authenticated existing-account invitation acceptance endpoint
- [x] Lock invitation row and enforce expiry, one-time use and matching identity contact
- [x] Add tenant membership and least-privilege customer role without duplicate global identity
- [x] Upsert tenant customer profile and record explicit Terms/Privacy consent
- [x] Preserve new-customer invitation registration behavior
- [x] Add existing-account invitation linking UI to customer mobile app
- [x] Require explicit Terms and Privacy acknowledgement in the linking UI
- [x] Keep checkout idempotency key stable across retries; rotate after success
- [x] Preserve P25 marketplace discovery and P21 server-side single-store checkout/order APIs
- [x] Preserve COD checkout; keep online payment blocked until a real PSP session flow exists
- [x] Add P26 marketplace ordering contract tests
- [x] Update README, phase tracker, master roadmap and open-gap register
- [ ] Apply migrations and execute PostgreSQL/RLS/invitation replay integration tests
- [ ] Run backend semantic typecheck and full Vitest suite
- [ ] Build Expo app and test account linking, COD checkout and order tracking on devices
- [ ] Integrate a real PSP session/redirect/return flow
- [ ] Integrate authoritative delivery serviceability, fees and capacity

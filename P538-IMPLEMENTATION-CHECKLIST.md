# P538 Implementation Checklist

- [x] Issue customer-owned OTP for exchange fulfilment awaiting recipient proof.
- [x] Enforce per-fulfilment cooldown, hourly cap and five-minute expiry.
- [x] Verify OTP with HMAC and timing-safe comparison.
- [x] Lock challenge after repeated invalid attempts.
- [x] Require recipient name and signature text.
- [x] Persist immutable tenant-scoped proof evidence.
- [x] Mark fulfilment delivered and exchange quote fulfilled after valid proof.
- [x] Add customer endpoints and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute SMS provider, abuse, database/RLS, build and browser acceptance.
- [ ] Add photo evidence and guest customer proof.

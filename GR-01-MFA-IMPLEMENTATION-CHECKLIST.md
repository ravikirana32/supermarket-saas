# GR-01 MFA Implementation Checklist

- [x] Encrypted TOTP secret storage
- [x] Authenticated enrollment endpoint
- [x] TOTP confirmation and status endpoint
- [x] One-time hashed recovery codes
- [x] Recovery-code consumption
- [x] MFA disable requires a valid factor
- [x] Database migration and static contract tests
- [ ] Enforce MFA during login with a short-lived challenge
- [ ] Add step-up authentication for sensitive actions
- [ ] Add trusted-device policy and user-facing UI
- [ ] Execute runtime and authenticator interoperability tests (deferred)

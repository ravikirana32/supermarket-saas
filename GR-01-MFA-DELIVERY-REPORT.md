# GR-01 MFA Delivery Report

## Implemented source increment
- Authenticated MFA status, enrollment, confirmation and disable endpoints.
- TOTP using RFC 6238-compatible HMAC-SHA1, six digits, 30-second period and ±1 time-step tolerance.
- TOTP seed encrypted with AES-256-GCM; key supplied through `MFA_ENCRYPTION_KEY`.
- Ten recovery codes generated once; only SHA-256 hashes are stored; each recovery code is consumed atomically on use.
- Pending enrollment expires after ten minutes.
- Migration `202611250032-user-mfa-recovery.sql` adds MFA and recovery-code tables.

## API
- `GET /api/auth/mfa`
- `POST /api/auth/mfa/enrollment`
- `POST /api/auth/mfa/confirm` with `{ "code": "123456" }`
- `POST /api/auth/mfa/disable` with TOTP or unused recovery code

## Security/configuration limitations
- `MFA_ENCRYPTION_KEY` must be configured before enrollment; there is intentionally no hard-coded fallback.
- Password login does not yet require MFA challenge; GAP-233 tracks enforcement and step-up policy.
- Enrollment response includes secret and otpauth URI for authenticator provisioning; clients must avoid logging them.
- Rate limiting currently uses the existing process-local limiter; distributed limiting remains GAP-015/GAP-030.
- Runtime tests, PostgreSQL migration execution and authenticator interoperability tests are deferred.

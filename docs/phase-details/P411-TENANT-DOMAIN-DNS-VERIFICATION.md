# P411 — Tenant custom-domain DNS TXT verification

## Delivered
- Tenant domain registration returns a DNS TXT challenge: host `_supermarket-verify.<domain>` and the exact cryptographically random token value.
- Verification performs a DNS TXT lookup for the registered host and requires an exact token match before changing `pending` to `verified`.
- Missing/unpublished records return `DOMAIN_DNS_CHALLENGE_NOT_FOUND` and do not change domain state.
- Verification is tenant-scoped, checks the stored challenge token, and repeated requests for an already verified domain return an idempotent replay response.

## Remaining
- GAP-223 remains PARTIAL for automated TLS issuance, edge routing and final custom-domain activation.
- DNS/network, API, build and browser acceptance remain owner-deferred; source contract tests are authored but not executed.

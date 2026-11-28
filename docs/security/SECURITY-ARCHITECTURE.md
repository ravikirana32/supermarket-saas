# Security Architecture

- Password hashing using a modern password hashing algorithm and managed parameters.
- Short-lived access tokens; refresh-token rotation and reuse detection.
- MFA for privileged users.
- Tenant and store authorization on every protected request.
- PostgreSQL RLS as defense in depth.
- TLS for cloud and edge connections.
- Device registration, revocation and key rotation.
- Signed configuration packages with expiry.
- Secrets manager; no secrets committed to Git.
- Input validation, output encoding, CSRF protection where cookie auth is used, secure headers and rate limiting.
- Electron context isolation, sandboxing where compatible, strict IPC allowlists and no unrestricted Node integration in renderer.
- Payment provider tokenization; never store raw card data.
- Signed webhooks and replay protection.
- Append-only audit for privileged and financial operations.
- Encrypted backups and tested restore drills.
- Dependency scanning, SBOM and signed release artifacts.

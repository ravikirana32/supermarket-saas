# P254 — POS Security and Terminal Lifecycle

## Delivered
- One-time terminal secret rotation with SHA-256 storage, monotonically increasing secret version and audit event.
- MFA-protected suspend/resume and lost-device reporting.
- Lost-device report revokes server-side terminal authentication immediately and records a remote-wipe request marker.
- Configurable terminal idle timeout; first request after inactivity locks the terminal and requires MFA-protected supervisor unlock.
- Optional active cashier/open cash-shift requirement per terminal.
- Terminal policy and lifecycle APIs, migration 140/rollback, source contract tests and CI wiring.

## Security boundaries
- The terminal secret is shown only once at registration/rotation.
- Rotation invalidates the previous secret immediately.
- Revocation prevents further API authentication.
- remote_wipe_requested_at is an auditable request marker. Physical device wipe requires a managed-device agent/MDM integration and is not claimed by this phase.
- Idle timeout uses terminal last-seen activity and requires a supervisor unlock; it is not a user-specific POS session refresh system.

## Validation
Source tests are CI-wired but not executed in this authoring environment. PostgreSQL migration/RLS, concurrent terminal requests, MFA authorization, cash-shift binding, Electron secure-storage and OS runtime tests remain pending. GAP-087 advances to PARTIAL; GAP-088 remains PARTIAL and GAP-092 remains OPEN.

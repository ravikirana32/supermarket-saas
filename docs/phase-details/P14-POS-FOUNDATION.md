# P14 — POS Foundation

## Objective
Deliver the Electron desktop POS shell and the first server-authorized terminal lifecycle while reusing tenant identity, store membership, catalogue and pricing rules.

## Delivered source
- API startup entrypoint (`backend/api/src/index.ts`) so the existing API dev script authenticates PostgreSQL and starts the Express server.
- CORS allowlist supports the admin and POS development origins and the terminal authentication headers.
- Electron 33 desktop shell with React 18 + Vite + TypeScript renderer.
- Main process with context isolation, Node integration disabled and sandbox enabled.
- Narrow preload IPC allowlist; no arbitrary IPC channel or Node access is exposed to the renderer.
- Device identity generated once and retained in the app user-data directory.
- Terminal registration bound to tenant + active store; duplicate device fingerprints are rejected.
- Terminal secret generated from cryptographic randomness, stored as SHA-256 hash server-side, returned once and persisted encrypted with Electron `safeStorage`.
- Terminal credential validation on POS catalogue and pricing endpoints; requests must also carry authenticated staff access token and active store membership.
- Store-scoped terminal list and revoke operations with audit events.
- POS catalogue lookup by product name, SKU and barcode, filtered to active tenant/store assortment.
- POS pricing quote delegates to the shared P07 pricing engine and derives the registered store state code server-side.
- SQLite schema foundation for terminal profile and cached catalogue snapshot. It is not yet an offline transaction engine.
- POS API permission codes and tenant RLS on terminal/audit tables.

## API
- `POST /api/pos/terminals/register` — authenticated staff, `x-tenant-slug`, `x-store-id`, store permission `pos.terminal.manage`; returns one-time terminal secret.
- `GET /api/pos/stores/:storeId/terminals` — list store terminals.
- `POST /api/pos/stores/:storeId/terminals/:terminalId/revoke` — revoke terminal and audit.
- `GET /api/pos/catalogue/search?q=...&limit=...` — requires staff bearer token, tenant context, `x-pos-terminal-id`, `x-pos-terminal-secret`, terminal-use and catalogue permissions.
- `POST /api/pos/pricing/quote` — same terminal authentication plus pricing permission; body includes `variantId`, `quantity`, optional `asOf`. Store state is read from registered store address.

## Terminal authentication headers
- `Authorization: Bearer <staff-access-token>`
- `x-tenant-slug: <tenant-slug>`
- `x-pos-terminal-id: <terminal-uuid>`
- `x-pos-terminal-secret: <one-time-issued-secret>`
- Optional `x-store-id` must match the terminal's registered store.

Terminal secret is never stored in plaintext in PostgreSQL. On the desktop, it is encrypted using OS-backed Electron `safeStorage`. If secure storage is unavailable, credential persistence fails closed.

## Security posture
- Renderer uses context isolation and sandbox; Node integration disabled.
- CSP disallows remote scripts and limits network connections.
- Main process exposes only runtime info and encrypted terminal credential operations.
- Device fingerprint is hashed before persistence.
- Terminal auth requires active terminal plus active store membership for the staff user.
- Terminal revoke is store-permission controlled and tenant-scoped.
- Shared pricing service remains authoritative; renderer cannot supply its own tax state or price.

## Explicit limitations
- P14 is a POS foundation, not a completed checkout or billing flow.
- No cart persistence, order creation, tender/payment processing, receipt issuance or cash management yet (P15/P17).
- No offline checkout, local stock authority, sync queue or conflict resolution (P19).
- SQLite schema is a prepared persistence contract and is not yet wired to a native SQLite driver.
- No barcode scanner/printer/scale/payment terminal hardware integration (P18).
- Terminal access token refresh/logout UX, credential rotation, remote wipe and device posture controls remain future hardening.
- Store state currently comes from the registered address; interstate customer supply and customer-specific tax context are not modelled.
- No package installation, Electron launch, PostgreSQL migration, TypeScript compile, API test or native packaging has been executed in this environment.

## Verification checklist
1. Apply migrations P01–P14 to a clean PostgreSQL database.
2. Verify terminal registration requires tenant membership and store permission.
3. Verify duplicate device fingerprint and terminal code are rejected.
4. Verify secret is hashed in DB and returned only once.
5. Verify revoked/suspended terminal cannot access catalogue or pricing.
6. Verify staff without active store membership cannot use a terminal.
7. Verify terminal store mismatch is denied.
8. Verify catalogue search respects tenant and store assortment.
9. Verify POS quote uses server-side store state and shared pricing rules.
10. Build, launch and package Electron on supported macOS, Windows and Linux runners; test safeStorage availability.

## Exit status
POS desktop/API foundation source delivered. Runtime and packaged desktop verification pending. P15 is Billing Engine.

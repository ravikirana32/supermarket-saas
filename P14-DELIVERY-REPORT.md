# P14 Delivery Report — POS Foundation

**Project:** SUPERMARKET-SAAS-001  
**Baseline:** P13 cumulative  
**Delivered phase:** P14  
**Next phase:** P15 — Billing Engine  
**Delivery policy:** cumulative archive only

## Delivered source
- API startup entrypoint (`backend/api/src/index.ts`) so the existing API dev script authenticates PostgreSQL and starts Express.
- CORS allowlist supports admin/POS development origins and terminal auth headers.
- Electron + React + Vite + TypeScript desktop POS shell.
- Secure BrowserWindow defaults: context isolation, sandbox, Node integration disabled and restrictive CSP.
- Narrow CommonJS preload bridge with allowlisted IPC operations.
- Stable device identity persisted locally.
- OS-backed Electron safeStorage encryption for the one-time terminal credential.
- Terminal registration, listing and store-scoped revocation APIs.
- Terminal secret cryptographic generation and SHA-256 hash storage.
- Tenant RLS on terminal and terminal audit tables.
- Active store membership check during terminal authentication.
- Terminal/store binding and mismatch rejection.
- Store-assortment-aware product/variant lookup by name, SKU and barcode.
- Shared pricing engine integration; store state is derived server-side from the registered address.
- SQLite schema foundation for terminal profile and cached catalogue snapshot (not wired to offline checkout).
- API permission codes, contract tests, phase docs and P15 handoff.

## API endpoints
- `POST /api/pos/terminals/register`
- `GET /api/pos/stores/:storeId/terminals`
- `POST /api/pos/stores/:storeId/terminals/:terminalId/revoke`
- `GET /api/pos/catalogue/search?q=...&limit=...`
- `POST /api/pos/pricing/quote`

## Security notes
Terminal secrets are returned once and stored hashed in PostgreSQL. Desktop persistence uses Electron `safeStorage`; the app refuses to persist the credential when OS-backed encryption is unavailable. POS APIs require a staff bearer token, tenant context, terminal ID/secret, active terminal and active store membership.

## Verification status
Static source-integrity checks are planned at packaging. No dependency installation, TypeScript compile, PostgreSQL migration execution, API integration test, Electron launch, native packaging or cross-platform test has been run. Do not treat this source delivery as runtime-certified or production-ready.

## Known gaps
See GAP-087 through GAP-092. P14 does not deliver checkout, tenders, receipts, hardware adapters or offline transactions.

## Phase result
P14 source and documentation delivered. Next phase: P15 Billing Engine.

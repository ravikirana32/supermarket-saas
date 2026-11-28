# P179 Implementation Checklist

- [x] Verify P178 archive checksum and CRC before extraction.
- [x] Audit API build/typecheck scripts and TypeScript config.
- [x] Audit Superadmin build/typecheck scripts and Vite config.
- [x] Audit storefront build script and TypeScript/Vite configs.
- [x] Audit POS build script, main/renderer TypeScript configs and Vite config.
- [x] Audit mobile typecheck and Expo config; distinguish tenant config from native app build.
- [x] Add sequential build runner with explicit opt-in and lockfile prerequisite.
- [x] Add sanitized build result evidence output.
- [x] Add source verifier, package scripts, phase docs and runbook.
- [x] Run offline readiness and prior phase regression verifiers.
- [ ] Generate and review real lockfile after explicit registry approval.
- [ ] Frozen dependency installation.
- [ ] Execute actual workspace builds/typechecks and retain results.
- [ ] Execute disposable DB/API/browser acceptance when prerequisites are available.

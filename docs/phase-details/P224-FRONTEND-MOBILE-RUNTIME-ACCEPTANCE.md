# P224 — Frontend and Mobile Runtime Acceptance

## Web applications
- Storefront, superadmin and POS renderer production builds must complete.
- Generated index.html files and all local script/style asset references must exist.
- Each Vite production preview must serve a successful HTTP response.
- Frontend build artifacts are not treated as proof of API integration; business-flow E2E remains a later acceptance requirement.

## Customer mobile
- TypeScript checks and tenant-brand validation must pass.
- Expo Android export must generate metadata and an Android JavaScript bundle.
- Tenant identifiers, scheme and reverse-DNS application IDs remain validated by the existing branding configuration tool.
- App signing, store submission and real-device validation are not performed in CI without owner-controlled signing credentials/devices.

## Acceptance status
CI wiring and artifact checks are delivered. Runtime acceptance remains blocked by GitHub runner allocation. No app-store binary or production release is claimed.

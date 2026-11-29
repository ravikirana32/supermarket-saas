# apps

Reserved for implementation in the relevant roadmap phase. This directory is intentionally scaffolded; no production functionality is claimed in P01.


## Storefront (P20)
`storefront/` is the independent white-label React/Vite supermarket website. See `storefront/README.md` for environment and route configuration.


## Customer mobile (P22/P23)
`customer-mobile/` is the common Expo customer app. Tenant-specific native builds use `app.config.js`, `branding/tenant.example.json`, `eas.json` and `scripts/build-tenant.mjs`. The generic marketplace build remains available. See `../docs/phase-details/P23-BRANDED-MOBILE.md` for the tenant build workflow and platform association requirements.


- `superadmin/`: P30 React/Vite SaaS platform control-plane dashboard.


## Store admin (P271)
`store-admin/` is the store-scoped campaign management workspace for campaign authoring, segment audience previews and aggregate operations analytics. It is separate from the platform Superadmin control plane.

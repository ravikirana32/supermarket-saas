# P23 — Branded Tenant Mobile Applications

## Objective
Package the shared customer mobile application as tenant-specific Android/iOS applications without maintaining separate source forks. Tenant branding is a build-time configuration; API tenant authorization remains enforced by the backend.

## Delivered source
- `apps/customer-mobile/app.config.js`: dynamic Expo configuration for display name, slug, URL scheme, Android application ID, iOS bundle ID, icon/splash paths and optional verified-link domain declarations.
- `apps/customer-mobile/src/brand.ts`: build-time public branding constants used by the common UI for brand name, header, primary and accent colours, tenant slug and support/privacy URL metadata.
- Tenant-branded app locks its tenant slug from `EXPO_PUBLIC_TENANT_SLUG`; generic marketplace builds continue to ask for tenant slug.
- `apps/customer-mobile/branding/tenant.example.json`: sample tenant profile. Copy it to a tenant-specific configuration and provide unique reverse-DNS identifiers and optional icon/splash assets.
- `apps/customer-mobile/eas.json`: development, preview and production EAS build profiles.
- `scripts/validate-brand-config.mjs`: validates required metadata, package identifiers, hex colours and referenced image assets.
- `scripts/build-tenant.mjs`: passes the selected tenant configuration as build-time environment to EAS without shell-evaluating tenant-provided values.
- `src/deep-links.ts`: strict parser for `scheme://store/{tenantSlug}/{storeSlug}/{storeCode}` and `https://{tenantDomain}/store/{tenantSlug}/{storeSlug}/{storeCode}` routes. The app listens for initial and incoming React Native Linking URLs and pre-fills the store selection screen.
- Example Android Digital Asset Links and Apple App Site Association files document the hosting-side domain verification requirements.

## Build a tenant app
From `apps/customer-mobile`:

```bash
cp branding/tenant.example.json branding/my-store.json
# Edit tenantSlug, brand name, scheme, Android/iOS identifiers and colours.
node scripts/validate-brand-config.mjs branding/my-store.json
node scripts/build-tenant.mjs branding/my-store.json preview
```

The command requires EAS CLI authentication and a configured EAS project. For production use the `production` profile. Supply tenant icon/splash images and set `iconPath` / `splashPath` in the JSON (paths are relative to the JSON file). The paths must point to real image assets. Never reuse the same Android package or iOS bundle identifier for different store applications.

## Deep links
- Custom scheme: `demosupermarket://store/demo-supermarket/central/STORE01`
- Universal/app link: `https://shop.example.com/store/demo-supermarket/central/STORE01`

The example profile declares native link associations. Domain ownership still needs to be proven by hosting the generated association files at `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`, replacing placeholders with the real package/bundle IDs, Apple Team ID and Play App Signing SHA-256 fingerprint. HTTPS domain verification and real-device link opening are not certified by source checks.

## Security and tenancy
- Brand values are public application metadata, not secrets. Do not place API keys, signing credentials, provider secrets or customer data in Expo `EXPO_PUBLIC_*` variables.
- Tenant slug is a routing hint only. Authenticated APIs still require a valid user token and backend tenant membership; a branded binary does not bypass tenant authorization.
- Per-tenant bundle IDs are immutable distribution identities after app-store publication. Plan package names, Apple Developer accounts, signing credentials, privacy declarations and store listings before first release.
- The generic marketplace app and tenant-specific builds share the same source. A tenant-branded app does not yet provide separate app-store publishing automation or an admin UI for brand management.

## Verification and limitations
- Brand profile validation and app config evaluation are source-level checks.
- EAS builds, signing, store upload, Apple/Google verification, deep-link behavior on devices and app-store review were not run.
- Tenant logo/splash assets, app-store listing content, signing secrets, Apple Team ID and Play signing fingerprint are customer/deployment inputs.
- P23 does not implement live runtime theme switching or an admin branding editor; branding is selected at build time.

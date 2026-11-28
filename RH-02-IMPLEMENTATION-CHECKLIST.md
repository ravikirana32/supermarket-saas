# RH-02 Implementation Checklist

- [x] Pin CI pnpm version to the exact root package-manager version.
- [x] Require a committed lockfile before dependency installation.
- [x] Use frozen-lockfile installation in CI.
- [x] Add least-privilege workflow permissions and concurrency cancellation.
- [x] Expand CI checks across API, storefront, superadmin, POS and customer mobile packages.
- [x] Preserve P01–P30 source and prior delivery evidence.
- [ ] Generate and commit `pnpm-lock.yaml` in a network-enabled environment.
- [ ] Execute CI with frozen dependency installation.
- [ ] Provision PostgreSQL/PostGIS and Redis test services; execute migrations and API integration tests.
- [ ] Execute browser and native device E2E suites.

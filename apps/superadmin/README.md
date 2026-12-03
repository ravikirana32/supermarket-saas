# Superadmin control plane (P30)

Initial React/Vite dashboard for the protected platform commercialization overview API.

- Configure `VITE_API_URL` (default `http://localhost:8080/api`).
- Install workspace dependencies, then run `pnpm --dir apps/superadmin dev`.
- Supply a short-lived bearer token for a user granted `platform.tenants.read`.
- No token is persisted to browser storage.
- API operations are documented in `docs/phase-details/P30-SAAS-COMMERCIALIZATION.md`.

This is an initial operational dashboard, not a full billing/tenant administration console.


## Marketplace Razorpay Route operations
- Open the `marketplace-route` tab to load or update seller store-to-Razorpay Linked Account mappings and commission basis points.
- The same panel provides parent payment/reversal/refund reconciliation and approved parent refund execution. These actions require the corresponding platform marketplace permissions and recent MFA.
- Seller Linked Account onboarding/KYC is performed in Razorpay Dashboard; the panel only maps the provider-issued account ID after onboarding.

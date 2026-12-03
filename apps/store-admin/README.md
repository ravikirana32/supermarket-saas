# Store Admin — Loyalty and Finance Operations

Run with `pnpm --dir apps/store-admin dev` (port 5176). Set `VITE_API_URL` to the API base URL. Store managers sign in through the existing tenant identity flow, complete MFA when required, and enter the store UUID for loyalty campaign configuration and analytics. Campaign writes use the existing store permission and recent-MFA protected APIs.

The Finance Outbox tab is tenant-scoped and requires the corresponding finance read/manage permissions. It exposes pending/stale/dead-letter status, recent attempt history, date-bounded missing-journal reconciliation and MFA-protected dead-letter requeue with a required operator reason. The background worker must be running separately:

```sh
pnpm finance:posting-outbox-worker
```

Tokens remain in memory only. The app does not store credentials or access tokens in browser storage.


## P328 — Supplier finance operations UI
The Accounting workspace now exposes accepted-GRN invoice matching, supplier credit-note issuance/readback, and optional TDS inputs during supplier invoice payment. Credit-note allocation JSON must include the P322 `matchId`, P320 `supplierReturnReceiptLineId`, and accepted quantity. TDS is optional; when used, provide a taxable base, statutory section, rate basis points and an existing liability account code. These actions use existing MFA/permission-gated finance APIs.

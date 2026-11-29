# Store Admin — Loyalty Campaigns

Run with `pnpm --dir apps/store-admin dev` (port 5176). Set `VITE_API_URL` to the API base URL. Store managers sign in through the existing tenant identity flow, complete MFA when required, and enter the store UUID. Campaign writes use the existing store permission and recent-MFA protected APIs. Tokens remain in memory only.

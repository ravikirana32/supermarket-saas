# GR7-08 Delivery Report — Exchange quote and settlement preview

## Delivered
- Added `POST /billing/exchanges/quote` under the authenticated tenant-scoped billing router and `billing.adjustment.create` permission.
- Validates original bill ownership/store, return-line membership, positive quantities, duplicate line/variant rejection and remaining returnable quantity after prior posted adjustments.
- Prices replacement items through existing `quoteCheckout`, preserving POS pricing, promotion/tax rules currently supported by that service.
- Allocates returned taxable/tax value proportionally in integer minor units with half-up rounding and reports customer-due/customer-refund/even settlement.
- Explicitly returns `executable: false` and a notice that no ledger or stock mutation has occurred. The legacy adjustment endpoint now rejects `type: exchange` so a return-only posting cannot be misrepresented as a completed exchange.

## Deliberate boundary
This increment is an exchange preflight/quote only. It does not implement the promised atomic exchange replacement sale. No stock, return, bill, tender, refund or receipt is posted. GAP-101 remains PARTIAL.

## Changed files
- `backend/api/src/billing/advanced-service.ts`
- `backend/api/src/billing/advanced-routes.ts`
- `backend/api/src/billing/advanced-contract.test.ts`
- `GR-07-PLAN.md`
- `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`
- `docs/open-gaps/GAP-REMEDIATION-HISTORY.md`

## Validation
- TypeScript `transpileModule` syntax diagnostics: PASS for service, route and contract test.
- Semantic TypeScript typecheck: NOT RUN (dependencies not installed in this workspace).
- Vitest: NOT RUN.
- PostgreSQL/API runtime, concurrency and RLS integration: NOT RUN.
- No migration added in this increment.

## Gap status
No status changes. Register remains 194 unique gaps: 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED; 163 outstanding.

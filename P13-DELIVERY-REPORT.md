# P13 Delivery Report — Inventory Reporting

**Project:** SUPERMARKET-SAAS-001  
**Baseline:** P12 cumulative  
**Delivered phase:** P13  
**Next phase:** P14 — POS Foundation  
**Delivery mode:** cumulative source archive

## Delivered
1. Stock-position report with on-hand, reserved, damaged, quarantined and available quantity.
2. Filterable stock movement report with references, actor, notes and date filters.
3. Batch expiry exposure report from batch-level balances.
4. Stock movement age classification (recent/slow/non-moving/dead), explicitly not sales velocity.
5. Estimated inventory valuation based on latest effective supplier price; rows identify estimate basis.
6. Replenishment run summary.
7. CSV export mode for all six report endpoints.
8. Stocktake schema, create/snapshot, count entry, submit and variance posting APIs.
9. Stocktake variance posting delegates to P08 `adjustStock` with deterministic per-line idempotency keys; no direct stock balance writes.
10. Tenant RLS, reporting and stocktake permissions, contract tests and P14 handoff.

## Key API endpoints
- `GET /api/reports/inventory/stock-position`
- `GET /api/reports/inventory/movements`
- `GET /api/reports/inventory/expiry`
- `GET /api/reports/inventory/aging`
- `GET /api/reports/inventory/valuation`
- `GET /api/reports/inventory/replenishment`
- `POST /api/inventory/stocktakes`
- `GET /api/inventory/stocktakes/:id`
- `PUT /api/inventory/stocktakes/:id/lines/:lineId/count`
- `POST /api/inventory/stocktakes/:id/submit`
- `POST /api/inventory/stocktakes/:id/post`

Add `?format=csv` to report endpoints for CSV output.

## Verification
- Source tree copied forward from P12 and P13 source/docs added.
- Archive CRC and SHA verification are performed at packaging time.
- Runtime PostgreSQL migration, TypeScript compilation, Jest/Vitest execution, API integration, tenant RLS and concurrency testing were **not run**. Do not treat this source delivery as runtime-certified or production-ready.

## Known limitations
- No POS/ecommerce sales history; aging is movement-age only.
- No accounting-grade cost valuation or GL posting.
- Stocktake currently snapshots positive existing balances only; no movement freeze or blind count.
- No scheduled reports/alerts/background exports.
- Supplier KPI remains fill rate only.
- See GAP-081 through GAP-086 in the master gap register.

## Phase result
P13 source implementation and documentation delivered. Next planned phase is P14 POS Foundation.

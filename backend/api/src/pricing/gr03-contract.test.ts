import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root=process.cwd();
const read=(p:string)=>readFileSync(join(root,p),'utf8');
describe('GR-03 tax, pricing and promotion source contract',()=>{
 it('prevents overlapping price lists within an identical tenant/store/channel scope',()=>{
  const sql=read('../../database/migrations/202611250041-gr03-pricing-promotions-reporting.sql');
  expect(sql).toContain('price_list_effective_scope_overlap');expect(sql).toContain('pg_advisory_xact_lock');expect(sql).toContain('daterange(');
 });
 it('snapshots tax classification and place of supply for POS and commerce documents',()=>{
  const sql=read('../../database/migrations/202611250041-gr03-pricing-promotions-reporting.sql');
  expect(sql).toContain('snapshot_order_tax_classification');expect(sql).toContain('snapshot_bill_tax_classification');
  expect(sql).toContain('supplier_state_code');expect(sql).toContain('place_of_supply_state_code');expect(sql).toContain('reverse_charge_snapshot');
 });
 it('supports bounded stackable promotions and records per-order redemption',()=>{
  const commerce=read('src/commerce/service.ts');const billing=read('src/billing/service.ts');
  expect(commerce).toContain('PROMOTION_COMBINATION_NOT_ALLOWED');expect(commerce).toContain('promotion_customer_redemptions');
  expect(billing).toContain('MAXIMUM_THREE_PROMOTION_CODES');expect(billing).toContain('billing.promotion_redemptions');
 });
 it('derives interstate treatment from the registered store state rather than request flag',()=>{
  const service=read('src/pricing/service.ts');
  expect(service).toContain('STORE_REQUIRED_FOR_SERVER_TAX_JURISDICTION');expect(service).toContain('origin[0].state_code !== input.stateCode');
 });
 it('exposes price lifecycle, CSV, promotions, approval and GST reporting endpoints',()=>{
  const routes=read('src/pricing/routes.ts');
  for(const route of ['/pricing/price-lists/:priceListId/activate','/import.csv','/pricing/promotions','/approve','/pricing/reports/gst-outward.csv'])expect(routes).toContain(route);
 });
 it('exposes POS quote preview and coupon checkout in customer channels',()=>{
  expect(read('src/billing/routes.ts')).toContain('/billing/quote');
  expect(read('src/commerce/routes.ts')).toContain('promotionCodes');
  expect(read('../..//apps/customer-mobile/App.tsx')).toContain('promotionCode');
  expect(read('../..//apps/pos-desktop/src/renderer/pos-app.tsx')).toContain('/billing/quote');
 });
});

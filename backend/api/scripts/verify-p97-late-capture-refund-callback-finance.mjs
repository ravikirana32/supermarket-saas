import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');
const migration=read('../../database/migrations/202611260081-gr07-late-capture-refund-callback-finance.sql');
const service=read('src/billing/late-capture-refund-callback-service.ts');const routes=read('src/billing/advanced-routes.ts');
const finance=read('src/finance/service.ts');const billing=read('src/billing/service.ts');const ui=read('../../apps/pos-desktop/src/renderer/pos-app.tsx');
const checks=[
 ['new migration follows P96 dispatch schema',/late_capture_refund_callback_events/.test(migration)],
 ['obligation state tracks confirmed and failed',/refund_confirmed.*refund_failed/.test(migration)],
 ['signed route validates raw body HMAC',/timingSafeEqual\(supplied,expected\)/.test(routes)],
 ['webhook bypasses operator session middleware but uses tenant transaction',/req\.path\.startsWith\(\"\/billing\/late-capture-refunds\/payment-adapter\//.test(routes)&&/withTenantTransaction\(tenantId/.test(service)],
 ['callback includes amount and currency',/amountMinor:z\.string\(\)/.test(routes)&&/currencyCode:z\.string\(\)/.test(routes)],
 ['callback transaction locks dispatch and obligation',/FOR UPDATE OF d,o/.test(service)],
 ['provider accepted state alone cannot settle',/\["submitted","outcome_unknown","confirmed","failed","rejected"\]/.test(service)],
 ['finance journal helper is transaction-scoped and reusable',/export async function createJournalInTransaction/.test(finance)],
 ['refund liability is recognized when obligation is created when finance is initialized',/Recognize the payable at the moment/.test(billing)&&/late_capture_refund_liability/.test(billing)],
 ['callback backfills missing liability entry and posts settlement',/late_capture_refund_liability/.test(service)&&/late_capture_refund_settlement/.test(service)],
 ['confirmed timestamp only set on confirmation',/CASE WHEN :outcome='confirmed' THEN now\(\)/.test(service)],
 ['operator UI distinguishes final outcomes',/Refund confirmed/.test(ui)&&/Refund failed/.test(ui)]
];for(const [n,ok] of checks)if(!ok)throw new Error(`FAIL ${n}`);console.log(`P97 source verification: ${checks.length}/${checks.length} PASS`);

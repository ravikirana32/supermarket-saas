import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');
const route=read('src/auth/customer-routes.ts');const mobile=read('../../apps/customer-mobile/App.tsx');
const retry=read('src/billing/late-capture-refund-retry-service.ts');const callback=read('src/billing/late-capture-refund-callback-service.ts');
const checks=[
 ['customer refund endpoint remains authenticated and tenant scoped',/get\("\/commerce\/customer\/refunds",requireAuth,resolveTenantContext/.test(route)&&/withTenantTransaction\(req\.tenant!\.tenantId/.test(route)],
 ['customer identity ownership is derived from signed-in user',/WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'/.test(route)],
 ['standard refund history retained',/FROM billing\.refund_intents r[\s\S]*JOIN billing\.bill_adjustments/.test(route)],
 ['late-capture obligations included in customer history',/FROM billing\.payment_capture_recovery_obligations o/.test(route)&&/UNION ALL/.test(route)],
 ['late-capture bill ownership checked against customer reference',/b\.customer_reference=:customerId/.test(route)],
 ['provider reference and dispatch attempts exposed',/d\.provider_reference AS "providerReference"/.test(route)&&/d\.dispatch_attempts AS "dispatchAttempts"/.test(route)],
 ['dispatch and operator retry history combined chronologically',/late_capture_refund_dispatch_events[\s\S]*UNION ALL[\s\S]*late_capture_refund_retry_requests/.test(route)],
 ['pagination total includes both refund types',/SELECT count\(\*\) FROM billing\.payment_capture_recovery_obligations/.test(route)],
 ['customer UI distinguishes late-capture refund records',/r\.refundType==='late_capture'\?'Payment capture refund':'Refund'/.test(mobile)],
 ['customer UI displays provider reference and attempt count',/Provider reference: \{r\.providerReference\}/.test(mobile)&&/dispatchAttempts/.test(mobile)],
 ['customer UI displays refund activity timeline',/Refund activity/.test(mobile)&&/r\.timeline\.map/.test(mobile)],
 ['retry remains restricted to definitive failed outcomes',/!\["failed","rejected"\]\.includes\(row\.dispatch_status\)/.test(retry)],
 ['signed callback remains terminal outcome authority',/LATE_CAPTURE_REFUND_CONTRADICTORY_OUTCOME/.test(callback)&&/outcome==="confirmed"/.test(callback)]
];for(const [name,ok] of checks)if(!ok)throw new Error(`FAIL ${name}`);console.log(`P100 source verification: ${checks.length}/${checks.length} PASS`);

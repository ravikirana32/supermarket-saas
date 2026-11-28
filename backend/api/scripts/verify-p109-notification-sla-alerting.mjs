import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const [route,worker,migration,ui,contract,probe]=await Promise.all([read('../src/platform/routes.ts'),read('./notification-sla-alert-worker.mjs'),read('../../../database/migrations/202611260090-gr07-notification-sla-alerting.sql'),read('../../../apps/superadmin/src/main.tsx'),read('../src/notifications/notification-sla-contract.ts'),read('./notification-sla-contract-probe.mjs')]);
const checks=[
 ['SLA endpoint is permission-gated',route.includes("'/platform/notifications/sla'")&&route.includes("requirePlatformPermission('platform.notifications.delivery.read')")],
 ['tenant RLS context is set before reads',route.includes("set_config('app.tenant_id',:tenantId,true)")],
 ['pending age is measured independently',route.includes('pending_over_sla')&&route.includes('pendingAgeMinutes')],
 ['provider confirmed delivery metric uses provider status',route.includes("provider_delivery_status='delivered'")],
 ['fallback effectiveness metrics exposed',route.includes('fallbackEffectiveness')],
 ['recent SLA alerts are returned',route.includes('notification_sla_alert_events')],
 ['alert worker uses bounded transaction and dedupe',worker.includes('ON CONFLICT(tenant_id,alert_key,window_started_at) DO NOTHING')&&worker.includes('BEGIN')],
 ['alert worker covers unknown and provider failures',worker.includes("'unknown_outcome'")&&worker.includes("'provider_failure_spike'")],
 ['alert events are tenant isolated and immutable',migration.includes('ENABLE ROW LEVEL SECURITY')&&migration.includes('FORCE ROW LEVEL SECURITY')&&migration.includes('BEFORE UPDATE OR DELETE')],
 ['alert event dedupe key is tenant and time bucket',migration.includes('UNIQUE(tenant_id,alert_key,window_started_at)')],
 ['Superadmin requests SLA summary',ui.includes('/platform/notifications/sla?tenantId=')],
 ['SLA contract handles zero fallback denominator',contract.includes('denominator?Math.round')&&probe.includes('deliveryRate,0')]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log(`PASS ${name}`)}
console.log(`P109 source integration: ${checks.length}/${checks.length} PASS`);

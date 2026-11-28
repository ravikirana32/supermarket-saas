import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const route = await readFile(new URL('../src/platform/routes.ts', import.meta.url), 'utf8');
const ui = await readFile(new URL('../../../apps/superadmin/src/main.tsx', import.meta.url), 'utf8');
const contract = await readFile(new URL('../src/notifications/notification-handover-analytics-contract.ts', import.meta.url), 'utf8');
const checks = [
  [route.includes("/platform/notifications/alerts/on-call-handover-analytics"), 'tenant analytics endpoint'],
  [route.includes("requirePlatformPermission('platform.notifications.delivery.read')"), 'read permission gate'],
  [route.includes("set_config('app.tenant_id',:tenantId,true)"), 'tenant RLS context'],
  [route.includes('notification_alert_handover_receipts'), 'receipt source'],
  [route.includes('notification_alert_handover_receipt_events'), 'immutable event source'],
  [route.includes('acceptedWithinSla'), 'SLA accepted numerator'],
  [route.includes('percentile_cont(0.95)'), 'p95 acknowledgement time'],
  [route.includes('overdueUnder1Hour') && route.includes('overdueOver24Hours'), 'pending ageing buckets'],
  [route.includes('GROUP BY r.to_user_id'), 'operator aggregation'],
  [route.includes('GROUP BY r.team_role_id'), 'team aggregation'],
  [route.includes('GROUP BY r.created_at::date'), 'daily trend'],
  [route.includes('LIMIT 1000'), 'bounded export rows'],
  [contract.includes('isValidHandoverAnalyticsRange'), 'date range guard'],
  [ui.includes('on-call-handover-analytics'), 'Superadmin analytics fetch'],
  [ui.includes('Operator acknowledgement performance'), 'operator dashboard'],
  [ui.includes('Team handover reliability'), 'team dashboard'],
  [ui.includes('Daily handover trend'), 'daily trend dashboard'],
  [ui.includes('Export handover CSV'), 'CSV export'],
  [ui.includes('handoverAnalyticsFrom') && ui.includes('handoverAnalyticsTo'), 'date range filters'],
  [ui.includes('Pending handover ageing'), 'overdue ageing dashboard'],
];
for (const [ok, label] of checks) assert.ok(ok, label);
console.log(`P116 source integration: ${checks.length}/${checks.length} PASS`);

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root = new URL('../../../', import.meta.url);
const worker = await readFile(new URL('backend/api/scripts/notification-outbox-worker.mjs', root), 'utf8');
const migration = await readFile(new URL('database/migrations/202611260084-gr07-notification-delivery-operations.sql', root), 'utf8');
const routes = await readFile(new URL('backend/api/src/platform/routes.ts', root), 'utf8');
const ui = await readFile(new URL('apps/superadmin/src/main.tsx', root), 'utf8');
const api = JSON.parse(await readFile(new URL('backend/api/package.json', root), 'utf8'));
const rootPkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const checks = [
  worker.includes('notification_delivery_attempts'),
  worker.includes('FOR UPDATE SKIP LOCKED'),
  worker.includes("'idempotency-key': row.id"),
  worker.includes("status='dead_letter'"),
  worker.includes('updateDeliveryOutcome(row'),
  migration.includes('notification_delivery_attempts'),
  migration.includes('reject_notification_delivery_attempt_mutation'),
  migration.includes('FORCE ROW LEVEL SECURITY'),
  migration.includes("CHECK (status IN ('pending','processing','sent','failed','cancelled','dead_letter'))"),
  Boolean(api.scripts['verify:p102-notification-delivery-operations']),
  Boolean(rootPkg.scripts['verify:p102-notification-delivery-operations']),
  Boolean(api.scripts['test:notification-delivery-operations']),
  routes.includes('/platform/notifications/delivery'),
  routes.includes('platform.notifications.delivery.read'),
  ui.includes('notification-delivery'),
  ui.includes('/platform/notifications/delivery')
];
checks.forEach((ok, i) => assert.equal(ok, true, `P102 assertion ${i + 1}`));
console.log(`P102 notification delivery source verification: ${checks.length}/${checks.length} PASS`);

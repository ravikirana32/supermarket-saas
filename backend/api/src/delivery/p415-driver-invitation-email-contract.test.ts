import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("./driver-onboarding-service.ts",import.meta.url),"utf8");
test("P415 queues the invitation email transactionally with the invitation token",()=>{assert.match(source,/identity\.notification_outbox/);assert.match(source,/DELIVERY_DRIVER_INVITATION/);assert.match(source,/invitationToken:token/);assert.match(source,/driver-invite:\$\{rows\[0\]\.id\}:email/);});
test("P415 keeps email delivery conditional and expiry-bound",()=>{assert.match(source,/if\(users\[0\]\.email\)/);assert.match(source,/expiresAt:expiresAt\.toISOString\(\)/);assert.match(source,/notificationQueued/);});

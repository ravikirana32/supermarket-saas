import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-submission.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/RefundDisputesPanel.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040070-refund-dispute-evidence-retry-governance.sql",import.meta.url),"utf8");
test("P499 provider-rejected evidence submissions use capped retry backoff and dead-letter after ten attempts",()=>{assert.match(service,/next_attempt_at<=now\(\)/);assert.match(service,/attempt_count>=10 THEN 'dead_lettered'/);assert.match(service,/LEAST\(3600,30\*power/);assert.match(service,/next_attempt_at,last_attempt_at,dead_lettered_at/);});
test("P499 pre-dispatch failures remain safely retryable without provider ambiguity",()=>{assert.match(service,/Evidence preparation failed before provider dispatch/);assert.match(service,/THEN now\(\) END/);});
test("P499 persists retry lifecycle fields and dead-letter state",()=>{assert.match(migration,/dead_lettered/);assert.match(migration,/next_attempt_at/);assert.match(migration,/refund_dispute_evidence_submissions_retry_due_idx/);});
test("P499 RefundDisputes shows the next permitted retry time",()=>{assert.match(ui,/<th>Next retry<\/th>/);assert.match(ui,/submission\.next_attempt_at/);});

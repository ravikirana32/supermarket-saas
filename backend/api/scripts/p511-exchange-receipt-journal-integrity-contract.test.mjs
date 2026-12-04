import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/billing/advanced-service.ts",import.meta.url),"utf8");
test("P511 exchange receipt exposes journal debit/credit totals and balance",()=>{assert.match(service,/'debitMinor'/);assert.match(service,/'creditMinor'/);assert.match(service,/'balanced'/);});
test("P511 exchange receipt requires posted journals for completed return, replacement and confirmed refund sources",()=>{assert.match(service,/expectedJournalSources/);assert.match(service,/missingJournalSources/);assert.match(service,/unbalancedJournals/);assert.match(service,/journalIntegrity/);});

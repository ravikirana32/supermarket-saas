import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P414 locks the journal header separately from cash-line aggregation",()=>{assert.match(service,/FROM finance\.journal_entries WHERE tenant_id=:tenantId AND id=:journalEntryId FOR SHARE/);assert.match(service,/FROM finance\.journal_lines l JOIN finance\.accounts a/);assert.doesNotMatch(service,/GROUP BY j\.id FOR SHARE OF j/);});
test("P414 preserves posted-state and exact cash-line validation",()=>{assert.match(service,/journalRows\[0\]\.status!=="posted"/);assert.match(service,/cashLineCount/);assert.match(service,/CASH_GL_JOURNAL_AMOUNT_OR_DIRECTION_MISMATCH/);});

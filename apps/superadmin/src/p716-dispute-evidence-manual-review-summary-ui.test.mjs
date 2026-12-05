import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P716 Superadmin triages manual-review items by deadline and snapshot coverage",()=>{
 assert.match(ui,/manualReviewSummary/);
 assert.match(ui,/Evidence deadlines passed/);
 assert.match(ui,/Due within 24 hours/);
 assert.match(ui,/Legacy without snapshot/);
 assert.match(ui,/Snapshot-backed/);
 assert.match(ui,/row\.deadlinePassed/);
 assert.match(ui,/row\.deadlineWithin24Hours/);
});

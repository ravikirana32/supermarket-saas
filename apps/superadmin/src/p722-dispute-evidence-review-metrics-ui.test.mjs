import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P722 Superadmin displays manual-review completion and escalation metrics",()=>{
 assert.match(ui,/manualReviewSummary\.reviewed/);
 assert.match(ui,/manualReviewSummary\.unreviewed/);
 assert.match(ui,/manualReviewSummary\.escalated/);
 assert.match(ui,/manualReviewSummary\.awaitingProvider/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P727 Superadmin loads older manual-review history pages",()=>{
 assert.match(ui,/manualReviewHistoryCursor/);
 assert.match(ui,/manualReviewHistoryHasMore/);
 assert.match(ui,/Load older review events/);
 assert.match(ui,/loadManualReviewHistory\(String\(manualReviewSelected\),true\)/);
});

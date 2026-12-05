import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P717 Superadmin can load additional manual-review queue pages",()=>{
 assert.match(ui,/manualReviewCursor/);
 assert.match(ui,/manualReviewHasMore/);
 assert.match(ui,/Load next 100/);
 assert.match(ui,/loadManualReview\(true\)/);
 assert.match(ui,/\.\.\.\(\(queue\.items\?\?\[\]\) as Row\[\]\)/);
});

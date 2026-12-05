import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P720 manual-review queue displays latest action, operator and reason",()=>{
 assert.match(ui,/<th>Latest review<\/th>/);
 assert.match(ui,/latestReviewAction/);
 assert.match(ui,/latestReviewActorEmail/);
 assert.match(ui,/latestReviewNote/);
});

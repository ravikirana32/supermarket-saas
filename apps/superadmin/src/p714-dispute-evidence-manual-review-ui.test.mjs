import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P714 Superadmin renders the read-only evidence manual-review queue",()=>{
 assert.match(ui,/loadManualReview/);
 assert.match(ui,/order-disputes\/evidence\/manual-review\?limit=100/);
 assert.match(ui,/Unknown provider outcomes are not automatically resent/);
 assert.match(ui,/requestSnapshotSha256/);
 assert.match(ui,/Provider evidence manual-review queue/);
});

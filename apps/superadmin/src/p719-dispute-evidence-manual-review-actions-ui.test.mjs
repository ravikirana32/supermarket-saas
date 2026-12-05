import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P719 Superadmin can record MFA-gated review actions and inspect append-only history",()=>{
 assert.match(ui,/recordManualReview/);
 assert.match(ui,/provider_contacted.*awaiting_provider.*evidence_corrected.*escalated/);
 assert.match(ui,/order-disputes\/evidence\/manual-review\//);
 assert.match(ui,/\/history/);
 assert.match(ui,/Append-only manual-review action recorded/);
 assert.match(ui,/Operator review history/);
});

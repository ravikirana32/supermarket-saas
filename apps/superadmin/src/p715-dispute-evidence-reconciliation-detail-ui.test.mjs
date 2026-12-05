import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P715 Superadmin shows evidence snapshot and reconciliation lifecycle metadata",()=>{
 assert.match(ui,/Snapshot SHA-256:/);
 assert.match(ui,/reconcile attempts:/);
 assert.match(ui,/Last reconciliation error:/);
 assert.match(ui,/lease expires:/);
});

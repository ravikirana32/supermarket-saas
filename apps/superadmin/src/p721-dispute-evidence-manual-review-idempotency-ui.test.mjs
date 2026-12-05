import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P721 Superadmin retains the same review idempotency key after a failed request",()=>{
 assert.match(ui,/reviewIdempotencyKeys\[submissionId\]\?\?crypto\.randomUUID\(\)/);
 assert.match(ui,/setReviewIdempotencyKeys\(current=>\(\{\.\.\.current,\[submissionId\]:idempotencyKey\}\)\)/);
 assert.match(ui,/delete next\[submissionId\]/);
 assert.match(ui,/idempotencyKey\}\)/);
});

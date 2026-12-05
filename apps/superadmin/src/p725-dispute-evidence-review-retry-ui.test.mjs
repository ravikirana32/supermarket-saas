import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("./CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P725 review idempotency key is retained until history and queue refresh both succeed",()=>{
 const post=ui.indexOf(',"POST",{action,note:note.trim(),idempotencyKey}');
 const history=ui.indexOf("await loadManualReviewHistory(submissionId)",post);
 const refresh=ui.indexOf("await loadManualReview(false)",history);
 const clear=ui.indexOf("delete next[submissionId]",refresh);
 assert.ok(post>=0&&history>post&&refresh>history&&clear>refresh);
});

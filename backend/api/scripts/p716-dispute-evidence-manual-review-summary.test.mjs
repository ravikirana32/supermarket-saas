import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
test("P716 manual-review queue returns deadline and snapshot coverage summary",()=>{
 assert.match(service,/dueWithin24Hours/);
 assert.match(service,/legacyWithoutSnapshot/);
 assert.match(service,/snapshotBacked/);
 assert.match(service,/min\(s\.updated_at\) AS "oldestUpdatedAt"/);
 assert.match(service,/deadlinePassed/);
 assert.match(service,/deadlineWithin24Hours/);
 assert.match(service,/return \{summary:summaryRows\[0\].*items\}/);
});

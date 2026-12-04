import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P418 review query uses only persisted reopen request columns",()=>{assert.match(source,/requested_by AS "requestedBy",status,reviewed_by AS "reviewedBy"/);assert.doesNotMatch(source,/requested_by AS "requestedBy",status,decision,/);});
test("P418 persists the review decision in the status column",()=>{assert.match(source,/SET status=:decision,reviewed_by=:userId/);});

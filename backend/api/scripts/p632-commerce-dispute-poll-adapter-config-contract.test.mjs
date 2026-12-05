import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P632 validates provider adapter URL and bounded token values",()=>{
 assert.match(worker,/typeof a\.baseUrl!=="string"/);
 assert.match(worker,/typeof a\.apiToken!=="string"/);
 assert.match(worker,/a\.apiToken\.length>4096/);
 assert.match(worker,/a\.apiToken\.trim\(\)!==a\.apiToken/);
 assert.match(worker,/url\.protocol!=="https:"\|\|url\.username\|\|url\.password\|\|url\.search\|\|url\.hash/);
});

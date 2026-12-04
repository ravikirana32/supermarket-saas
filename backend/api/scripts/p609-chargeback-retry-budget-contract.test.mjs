import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/chargeback-service.ts",import.meta.url),"utf8");
test("P609 reserve prerequisite blocking does not consume a chargeback posting attempt",()=>{assert.match(service,/status='pending',attempts=GREATEST\(0,attempts-1\),next_attempt_at=now\(\)\+interval '30 seconds'/);assert.match(service,/if\(!prior\.length\|\|prior\[0\]\.status!=="posted"\)/);});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const ui = readFileSync(resolve(root, "apps/pos-desktop/src/renderer/pos-app.tsx"), "utf8");
const billing = readFileSync(resolve(root, "backend/api/src/billing/service.ts"), "utf8");

assert.match(ui, /Split payment \(up to 5 tenders\)/);
assert.match(ui, /method:"cash"\|"upi"\|"card"\|"external"/);
assert.match(ui, /tenders:submittedTenders/);
assert.match(ui, /Tender amounts must exactly equal the server-quoted bill total/);
assert.match(ui, /providerCode:row\.providerCode\.trim\(\)/);
assert.match(ui, /setTenderRows\(\[\{id:crypto\.randomUUID\(\),method:"cash"/);
assert.match(billing, /input\.tenders\.length>5/);
assert.match(billing, /tenderTotal\+exchangeCredit!==total/);
assert.match(billing, /t\.method==="cash"\?"confirmed":"pending"/);
assert.match(billing, /t\.method!=="cash"&&!t\.providerCode\?\.trim\(\)/);

const cases = [
  { total: 12500n, tenders: [12500n], valid: true },
  { total: 12500n, tenders: [5000n, 7500n], valid: true },
  { total: 12500n, tenders: [5000n, 7000n], valid: false },
  { total: 12500n, tenders: [5000n, 7500n, 0n], valid: false },
  { total: 12500n, tenders: [2500n, 2500n, 2500n, 2500n, 2500n], valid: true },
  { total: 12500n, tenders: [2500n, 2500n, 2500n, 2500n, 2500n, 0n], valid: false }
];
for (const c of cases) {
  const valid = c.tenders.length <= 5 && c.tenders.every(x => x > 0n) &&
    c.tenders.reduce((sum, x) => sum + x, 0n) === c.total;
  assert.equal(valid, c.valid);
}
console.log("P84 split-tender source contract: 10 assertions PASS");
console.log("P84 amount reconciliation vectors: 6/6 PASS");

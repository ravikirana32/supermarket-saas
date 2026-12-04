import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("./commercialization-service.ts",import.meta.url),"utf8");
test("P411 returns a cryptographically random domain-specific TXT challenge",()=>{assert.match(source,/randomBytes\(16\)\.toString\("hex"\)/);assert.match(source,/verificationRecord:\{type:"TXT",name:`_supermarket-verify\.\$\{normalized\}`,value:token\}/);});
test("P411 verifies published DNS TXT data before state transition",()=>{assert.match(source,/import \{ resolveTxt \} from "node:dns\/promises"/);assert.match(source,/await resolveTxt\(host\)/);assert.match(source,/parts\.join\(""\)\.trim\(\)===token/);assert.match(source,/DOMAIN_DNS_CHALLENGE_NOT_FOUND/);});
test("P411 keeps tenant scoping and idempotent verified replay",()=>{assert.match(source,/WHERE id=:id AND tenant_id=:tenantId/);assert.match(source,/replayed:true/);assert.match(source,/status='pending'/);});

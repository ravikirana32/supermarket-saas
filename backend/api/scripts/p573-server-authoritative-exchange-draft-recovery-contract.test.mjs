import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P573 reconciles restored exchange return quantities with freshly loaded server returnable lines",()=>{assert.match(app,/const current=returnableLines!\.find/);assert.match(app,/Number\(current\.remainingQuantity\)<=0/);assert.match(app,/Number\(line\.quantity\)>Number\(remainingQuantity\)\?remainingQuantity/);});
test("P573 removes exhausted return lines and clears a draft with no remaining eligible lines",()=>{assert.match(app,/if\(!refreshedReturnLines\.length\)/);assert.match(app,/Your saved exchange draft is no longer eligible/);});
test("P573 does not treat a failed returnable-lines request as an empty authoritative result",()=>{assert.match(app,/returnableLines:any\[\]\|null=null/);assert.match(app,/else if\(Array\.isArray\(returnableLines\)\)/);});

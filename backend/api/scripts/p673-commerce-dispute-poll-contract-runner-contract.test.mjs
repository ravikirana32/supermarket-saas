import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const pkg=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
test("P673 exposes one aggregate command for the P643-P671 provider poll contracts",()=>{
 const command=pkg.scripts["test:commerce-dispute-poll-contracts"];
 assert.ok(command.startsWith("node --test "));
 for(let phase=643;phase<=671;phase++) assert.ok(command.includes(`scripts/p${phase}-commerce-dispute-`));
});

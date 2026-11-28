import test from "node:test";
import assert from "node:assert/strict";
import { createGovernedEvidenceObjectProviderClient } from "./p211-provider-operation-guard.mjs";
test("P212 operation executor encloses every provider operation", async () => {
 const order=[]; const client={put:async()=>{order.push("put");return 1},head:async()=>{order.push("head");return 2},deleteVersion:async()=>{order.push("delete");return 3}};
 const guarded=createGovernedEvidenceObjectProviderClient({client,authorize:async({action})=>{order.push("authorize:"+action);}});
 await guarded.put({});await guarded.head({});await guarded.deleteVersion({});
 assert.deepEqual(order,["authorize:provider.write","put","authorize:provider.read","head","authorize:provider.delete","delete"]);
});
test("P212 provider operation never reaches network when gate denies",async()=>{
 let called=false;const guarded=createGovernedEvidenceObjectProviderClient({client:{put:async()=>{called=true;}},authorize:async()=>{throw new Error("PROVIDER_EMERGENCY_DISABLED");}});
 await assert.rejects(guarded.put({}),/PROVIDER_EMERGENCY_DISABLED/);assert.equal(called,false);
});

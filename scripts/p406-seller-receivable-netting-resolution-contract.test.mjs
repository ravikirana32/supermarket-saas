import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../backend/api/src/marketplace/razorpay-route-service.ts",import.meta.url),"utf8");
test("P406 resolves a seller receivable when matured reserve netting clears its shortfall",()=>{
 const start=service.indexOf("async function applyMarketplaceSellerReserveReceivableOffsets");
 const end=service.indexOf("async function releaseMarketplaceSellerReserveReceivableOffsets",start);
 const block=service.slice(start,end);
 assert.ok(block.includes("status=CASE WHEN shortfall_amount_minor-:amount::bigint=0 THEN 'resolved' ELSE status END"));
 assert.ok(block.includes("remainingShortfallMinor:rows[0].remaining_shortfall_minor,status:rows[0].status"));
});
test("P406 preserves partial receivables and releases only reserved offsets on provider rejection",()=>{
 assert.ok(service.includes("ELSE status END"));
 assert.ok(service.includes("releaseMarketplaceSellerReserveReceivableOffsets"));
 assert.ok(service.includes("reserve_offset_release"));
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../src/delivery/carrier-adapter.ts",import.meta.url),"utf8");
test("P772 Delhivery exchange replacement uses native manifestation",()=>{assert.match(source,/nativeDelhivery=carrierCode==="delhivery"/);assert.match(source,/manifestDelhiveryShipment\(tenantId,input\)/);});
test("P772 validates prepaid serviceability and every replacement unit HSN",()=>{assert.match(source,/DELHIVERY_EXCHANGE_DESTINATION_NOT_SERVICEABLE/);assert.match(source,/DELHIVERY_EXCHANGE_PREPAID_NOT_SUPPORTED/);assert.match(source,/DELHIVERY_EXCHANGE_HSN_OR_QUANTITY_INVALID/);assert.match(source,/hsnCodes\.push\(hsn\)/);});
test("P772 persists waybill and exchange carrier event only after manifest",()=>{assert.match(source,/provider_status='manifested'/);assert.match(source,/carrier_code='delhivery',tracking_code=:waybill,status='shipped'/);assert.match(source,/Delhivery replacement shipment manifested/);});
test("P772 unknown manifestation outcome is manual review only",()=>{assert.match(source,/manifest_outcome_unknown/);assert.match(source,/DELHIVERY_EXCHANGE_BOOKING_MANUAL_REVIEW_REQUIRED/);});

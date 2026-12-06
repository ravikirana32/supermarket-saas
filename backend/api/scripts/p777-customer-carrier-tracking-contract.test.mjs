import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
const [service,mobile]=await Promise.all([read("../src/commerce/service.ts"),read("../../../apps/customer-mobile/App.tsx")]);
test("P777 customer order detail returns carrier and provider state",()=>{assert.match(service,/courier_name AS "courierName"/);assert.match(service,/provider_status AS "providerStatus"/);assert.match(service,/tracking_code AS "carrierTrackingCode"/);});
test("P777 customer carrier timeline is bounded and tenant/delivery scoped",()=>{assert.match(service,/FROM delivery\.delivery_events WHERE tenant_id=:tenantId AND delivery_id=:deliveryId/);assert.match(service,/ORDER BY occurred_at DESC LIMIT 100/);assert.match(service,/carrierEvents:publicCarrierEvents/);});
test("P777 single-store customer detail renders carrier tracking and event chronology",()=>{assert.match(mobile,/<Text style=\{S\.section\}>Delivery tracking<\/Text>/);assert.match(mobile,/Carrier updates/);assert.match(mobile,/detail\.delivery\.carrierEvents/);});
test("P777 marketplace child orders expose carrier status and events",()=>{assert.match(mobile,/c\.delivery\.carrierCode/);assert.match(mobile,/c\.delivery\.carrierEvents/);});

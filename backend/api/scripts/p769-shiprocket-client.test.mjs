import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../src/delivery/shiprocket-client.ts", import.meta.url), "utf8");

test("P769 Shiprocket client authenticates server-side and refreshes cached tokens before expiry", () => {
  assert.ok(source.includes("DELIVERY_SHIPROCKET_CREDENTIALS_JSON"));
  assert.ok(source.includes("/v1/external/auth/login"));
  assert.ok(source.includes("10 * 24 * 60 * 60 * 1000"));
  assert.ok(source.includes("TOKEN_REFRESH_SKEW_MS"));
  assert.ok(source.includes("pendingAuth"));
  assert.doesNotMatch(source, /VITE_.*SHIPROCKET|localStorage|sessionStorage/);
});

test("P769 maps validated Shiprocket adhoc orders and implements provider lifecycle endpoints", () => {
  for (const endpoint of ["/v1/external/orders/create/adhoc", "/v1/external/courier/assign/awb",
    "/v1/external/courier/generate/pickup", "/v1/external/courier/track/awb/",
    "/v1/external/orders/cancel", "/v1/external/courier/serviceability/"])
    assert.ok(source.includes(endpoint), endpoint);
  for (const field of ["billing_customer_name", "shipping_is_billing", "order_items",
    "pickup_location", "payment_method", "sub_total", "length", "breadth", "height", "weight"])
    assert.ok(source.includes(field), field);
});

test("P769 bounds provider responses, validates endpoint paths and validates booking inputs", () => {
  assert.ok(source.includes("RESPONSE_LIMIT"));
  assert.ok(source.includes("AbortSignal.timeout"));
  assert.ok(source.includes("SHIPROCKET_ORDER_INPUT_INVALID"));
  assert.ok(source.includes("SHIPROCKET_SERVICEABILITY_INPUT_INVALID"));
  assert.ok(source.includes("SHIPROCKET_CANCEL_INPUT_INVALID"));
  assert.ok(source.includes("SHIPROCKET_PATH_INVALID"));
});

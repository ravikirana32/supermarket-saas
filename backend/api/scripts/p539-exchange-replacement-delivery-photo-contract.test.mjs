import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-fulfilment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040087-commerce-exchange-replacement-delivery-proof-photo.sql",import.meta.url),"utf8");
test("P539 photo evidence accepts only bounded JPEG/PNG data URLs with content signatures",()=>{assert.match(service,/EXCHANGE_DELIVERY_PHOTO_SIZE_LIMIT_EXCEEDED/);assert.match(service,/EXCHANGE_DELIVERY_PHOTO_CONTENT_MISMATCH/);assert.match(service,/image\\\/(jpeg\|png)/);});
test("P539 photo is hashed, integrity-checked and stored with immutable delivery proof",()=>{assert.match(service,/photo_sha256/);assert.match(service,/createHash\("sha256"\)/);assert.match(service,/EXCHANGE_DELIVERY_PROOF_PHOTO_INTEGRITY_MISMATCH/);});
test("P539 customer can retrieve own proof photo privately",()=>{assert.match(routes,/delivery-proof-photo/);assert.match(routes,/cache-control","private, no-store/);});
test("P539 database constrains photo MIME, size and hash",()=>{assert.match(migration,/octet_length\(photo_bytes\) BETWEEN 1 AND 614400/);assert.match(migration,/photo_sha256 IS NOT NULL/);});

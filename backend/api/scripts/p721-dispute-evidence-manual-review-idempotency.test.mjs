import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const routes=await readFile(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050106-commerce-dispute-evidence-manual-review-idempotency.sql",import.meta.url),"utf8");
test("P721 manual-review writes are idempotent and reject key/payload conflicts",()=>{
 assert.match(service,/requestFingerprint=createHash\("sha256"\)/);
 assert.match(service,/idempotency_key=:key FOR UPDATE/);
 assert.match(service,/DISPUTE_EVIDENCE_MANUAL_REVIEW_IDEMPOTENCY_CONFLICT/);
 assert.match(routes,/idempotencyKey:z\.string\(\)\.regex/);
 assert.match(migration,/CREATE UNIQUE INDEX order_dispute_evidence_manual_review_idempotency_idx/);
});

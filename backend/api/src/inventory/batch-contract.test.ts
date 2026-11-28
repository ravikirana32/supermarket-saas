/**
 * P10 source contract checks. These assertions document expected contracts;
 * execute through the repository's configured test runner after dependencies
 * and PostgreSQL migrations are installed.
 */
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here=dirname(fileURLToPath(import.meta.url));
const migration=readFileSync(resolve(here,"../../../../database/migrations/202611240009-batch-expiry.sql"),"utf8");
const service=readFileSync(resolve(here,"batch-service.ts"),"utf8");

describe("P10 batch and expiry source contracts",()=>{
 it("isolates batch records by tenant and variant",()=>{
  expect(migration).toContain("UNIQUE (tenant_id,variant_id,batch_code)");
  expect(migration).toContain("batches_tenant_isolation");
 });
 it("prevents expired/non-active batches from FEFO allocation",()=>{
  expect(service).toContain("b.status='active'");
  expect(service).toContain("b.expiry_date>=CURRENT_DATE");
 });
 it("orders FEFO by earliest expiry and received date",()=>{
  expect(service).toContain("ORDER BY b.expiry_date ASC NULLS LAST,b.received_date ASC");
 });
 it("exposes recall and quarantine lifecycle states",()=>{
  expect(migration).toContain("'quarantined','blocked','recalled','expired','closed'");
 });
});

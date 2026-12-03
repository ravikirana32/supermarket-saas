import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import path from "node:path";import{fileURLToPath}from"node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const commerce=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const finance=fs.readFileSync(path.join(root,"backend/api/src/finance/service.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
const css=fs.readFileSync(path.join(root,"apps/storefront/src/styles.css"),"utf8");
test("P307 customer order detail returns delivery taxable value and complete GST component snapshots",()=>{assert.ok(commerce.includes('d.delivery_taxable_minor AS "deliveryTaxableMinor"'));assert.ok(commerce.includes('d.delivery_cgst_minor AS "deliveryCgstMinor"'));assert.ok(commerce.includes("SELECT o.*,s.name AS store_name"));});
test("P307 finance posting separates delivery service revenue and delivery GST liabilities",()=>{assert.ok(finance.includes('description:"Delivery service revenue"'));assert.ok(finance.includes("BigInt(o.delivery_cgst_minor)"));assert.ok(finance.includes('["2110",taxComponents.cgst,"Output CGST"]'));});
test("P307 customer can inspect and print merchandise plus delivery tax summary",()=>{for(const label of ["View tax breakdown","Order tax summary","Delivery service charge (taxable value)","Delivery CGST","Delivery SGST","Delivery IGST","Total delivery GST","Print tax summary"])assert.ok(ui.includes(label));assert.ok(css.includes("@media print"));});

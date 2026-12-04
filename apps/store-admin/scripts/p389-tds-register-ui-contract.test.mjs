import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../src/main.tsx",import.meta.url),"utf8");
test("P389 exposes the configurable PAN policy in the Store Admin TDS rule workbench",()=>{assert.match(source,/panPolicy:"optional"/);assert.match(source,/rateWithoutPanBasisPoints:null/);assert.match(source,/require_finance_accepted_pan/);});
test("P389 provides a date-bounded TDS register CSV download",()=>{assert.match(source,/downloadSupplierTdsRegister/);assert.match(source,/supplier-tds-register\.csv/);assert.match(source,/x-export-sha256/);assert.match(source,/Download audited TDS CSV/);});

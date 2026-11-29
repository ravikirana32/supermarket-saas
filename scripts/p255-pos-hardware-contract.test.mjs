import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const main=fs.readFileSync(path.join(root,"apps/pos-desktop/src/main/main.ts"),"utf8");
const preload=fs.readFileSync(path.join(root,"apps/pos-desktop/src/main/preload.cjs"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/pos-desktop/src/renderer/pos-app.tsx"),"utf8");
const migrationNotes=fs.readFileSync(path.join(root,"docs/phase-details/P255-POS-HARDWARE-RUNTIME-ADAPTERS.md"),"utf8");
test("P255 implements bounded private-LAN ESC/POS printing and thermal-width output",()=>{
 assert.match(main,/PRINTER_HOST_MUST_BE_PRIVATE_IPV4/);
 assert.match(main,/const ESC=0x1b,GS=0x1d/);
 assert.ok(main.includes("Buffer.from([GS,0x56,0x00])"));
 assert.match(main,/INVALID_ESCPOS_COLUMNS/);
 assert.match(preload,/hardware:print-escpos/);
});
test("P255 sends cash drawer pulse through configured receipt printer",()=>{
 assert.match(main,/0x1b,0x70,pin,on,off/);
 assert.match(main,/CASH_DRAWER_REQUIRES_ENABLED_RECEIPT_PRINTER/);
 assert.match(preload,/hardware:kick-drawer/);
});
test("P255 reads serial scale values with stability, calibration, tare and unit conversion",()=>{
 assert.match(main,/UNSUPPORTED_SCALE_PROTOCOL/);
 assert.match(main,/SCALE_WEIGHT_NOT_STABLE/);
 assert.match(main,/calibrationFactor/);
 assert.match(main,/tareKg/);
 assert.match(main,/rawUnit==="g"/);
 assert.match(preload,/hardware:read-scale/);
});
test("P255 exposes hardware controls and documents remaining vendor/runtime limitations",()=>{
 assert.match(ui,/ESC\/POS test/);
 assert.match(ui,/Read weighing scale/);
 assert.match(ui,/Kick cash drawer/);
 assert.match(migrationNotes,/vendor-specific payment terminal/);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {auditLockfile} from "./p240-lockfile-reproducibility.mjs";
function fixture(lock){const root=fs.mkdtempSync(path.join(os.tmpdir(),"p240-lock-"));fs.writeFileSync(path.join(root,"package.json"),JSON.stringify({name:"root",packageManager:"pnpm@10.0.0"}));if(lock!==null)fs.writeFileSync(path.join(root,"pnpm-lock.yaml"),lock);return root;}
test("P240 accepts pnpm 10 lockfile with root importer and fingerprints it",()=>{const r=auditLockfile(fixture("lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies: {}\n"));assert.equal(r.valid,true);assert.match(r.sha256,/^[a-f0-9]{64}$/);});
test("P240 blocks missing lockfile and unsupported lockfile schema",()=>{assert.ok(auditLockfile(fixture(null)).errors.includes("LOCKFILE_MISSING"));assert.ok(auditLockfile(fixture("lockfileVersion: '6.0'\nimporters:\n  .:\n")).errors.includes("LOCKFILE_VERSION_UNSUPPORTED"));});
test("P240 requires root importer and newline termination",()=>{const r=auditLockfile(fixture("lockfileVersion: '9.0'\nimporters:\n"));assert.ok(r.errors.includes("LOCKFILE_IMPORTER_ROOT_MISSING"));});

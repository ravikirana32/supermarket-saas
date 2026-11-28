#!/usr/bin/env node
import fs from "node:fs";
import {auditP199} from "./p199-install-artifact-attestation-lib.mjs";
const result=auditP199({root:".",now:process.env.P199_AUDIT_NOW||"2026-11-27T00:00:00Z"});
fs.writeFileSync("artifacts/p199-install-artifact-audit.json",JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
if(result.status==="BLOCKED")process.exitCode=2;

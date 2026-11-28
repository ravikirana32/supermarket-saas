#!/usr/bin/env node
import fs from "node:fs";
import {auditEvidenceChain} from "./p198-evidence-chain-lib.mjs";
const result=auditEvidenceChain({root:".",now:process.env.P198_AUDIT_NOW||"2026-11-27T00:00:00Z"});
fs.writeFileSync("artifacts/p198-evidence-chain-audit.json",JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
if(result.status==="BLOCKED")process.exitCode=2;

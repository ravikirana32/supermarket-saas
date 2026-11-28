#!/usr/bin/env node
import fs from "node:fs";
import {auditP196} from "./p196-decision-ledger-lib.mjs";
const result=auditP196({root:".",now:process.env.P196_AUDIT_NOW||"2026-11-27T00:00:00.000Z"});
fs.mkdirSync("artifacts",{recursive:true});
fs.writeFileSync("artifacts/p196-decision-ledger-audit.json",JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
if(result.status==="BLOCKED")process.exitCode=2;

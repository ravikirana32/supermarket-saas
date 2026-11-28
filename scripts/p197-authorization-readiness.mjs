#!/usr/bin/env node
import fs from "node:fs";
import {buildAuthorizationReadiness} from "./p197-authorization-readiness-lib.mjs";
const result=buildAuthorizationReadiness({root:".",now:process.env.P197_AUDIT_NOW||"2026-11-27T00:00:00.000Z",maxAgeDays:Number(process.env.P197_MAX_APPROVAL_AGE_DAYS||90)});
fs.mkdirSync("artifacts",{recursive:true});
fs.writeFileSync("artifacts/p197-authorization-readiness.json",JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
if(result.status==="BLOCKED")process.exitCode=2;

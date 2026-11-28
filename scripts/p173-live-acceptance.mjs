import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inspectApiOrigin, inspectDatabaseTarget } from "../backend/api/scripts/p171-runtime-safety.mjs";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const enabled = process.env.P173_LIVE_ACCEPTANCE === "1" && process.env.P173_RUNTIME_TARGET === "disposable";
const db = inspectDatabaseTarget(process.env.DATABASE_URL);
const api = inspectApiOrigin(process.env.P171_API_ORIGIN);
const evidencePath = resolve(process.env.P173_EVIDENCE_FILE || "artifacts/p173-live-acceptance-evidence.json");
if (!evidencePath.startsWith(root + "/")) throw new Error("Evidence path must be inside repository");
if (!enabled) {
  console.log("SKIP: require P173_LIVE_ACCEPTANCE=1 and P173_RUNTIME_TARGET=disposable.");
  process.exit(0);
}
if (!db.ok || !api.ok) throw new Error("Unsafe or missing disposable database/API target.");
const dbUrl = new URL(process.env.DATABASE_URL);
if (dbUrl.port !== "55432" || dbUrl.hostname !== "localhost" && dbUrl.hostname !== "127.0.0.1" || !db.database.includes("p173")) {
  throw new Error("P173 live acceptance only accepts the dedicated local P173 database on port 55432.");
}
const checks = [];
const add = (name,status,reason) => checks.push({name,status,...(reason?{reason}:{})});
let apiHealthy=false;
try {
  const response=await fetch(new URL("/health/live",api.origin),{signal:AbortSignal.timeout(5000)});
  apiHealthy=response.status===200;
  add("API liveness",apiHealthy?"PASS":"FAIL",`HTTP_${response.status}`);
} catch { add("API liveness","BLOCKED","UNREACHABLE_OR_TIMEOUT"); }
const run = (name,args) => {
  const childEnv = {
    ...process.env,
    P172_READINESS_AUDIT: "1",
    P172_RUNTIME_TARGET: "disposable",
    P171_RUNTIME_ACCEPTANCE: "1",
    P171_RUNTIME_TARGET: "disposable"
  };
  const result=spawnSync("pnpm",args,{cwd:root,env:childEnv,encoding:"utf8",timeout:180000,maxBuffer:4*1024*1024});
  if(result.error) { add(name,"BLOCKED","PNPM_UNAVAILABLE"); return false; }
  add(name,result.status===0?"PASS":"FAIL",result.status===0?undefined:`EXIT_${result.status}`);
  if(result.status!==0) console.error(`${name} failed; output withheld from evidence.`);
  return result.status===0;
};
const requiredTokens = [
  "P169_TOKEN_NO_PLATFORM_PERMISSION",
  "P169_TOKEN_PLATFORM_READ",
  "P169_TOKEN_NO_MFA",
  "P169_TOKEN_EXPIRED_MFA",
  "P169_TOKEN_RECENT_MFA_NO_PERMISSION"
];
const missingTokens = requiredTokens.filter(name => !process.env[name]);
if(apiHealthy) {
  const readinessPassed = run("P172 readiness audit",["audit:p172-runtime-readiness"]);
  if (!readinessPassed) add("P171 integrated P168/P169 acceptance","BLOCKED","P172_READINESS_NOT_PASS");
  else if (missingTokens.length) {
    add("P169 authenticated test sessions","BLOCKED","REQUIRED_TEST_SESSIONS_MISSING");
    add("P171 integrated P168/P169 acceptance","BLOCKED","REQUIRED_TEST_SESSIONS_MISSING");
  } else run("P171 integrated P168/P169 acceptance",["test:p171-integrated-runtime"]);
} else {
  add("P172 readiness audit","BLOCKED","API_NOT_HEALTHY");
  add("P171 integrated P168/P169 acceptance","BLOCKED","API_NOT_HEALTHY");
}
const result=checks.some(x=>x.status==="FAIL")?"FAIL":checks.every(x=>x.status==="PASS")?"PASS":"BLOCKED";
const evidence={phase:"P173",kind:"disposable-live-acceptance",target:"disposable",startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),checks,result,secretsCaptured:false,productionActivationEnabled:false};
await mkdir(dirname(evidencePath),{recursive:true});
await writeFile(evidencePath,JSON.stringify(evidence,null,2)+"\n",{mode:0o600});
console.log(`P173 live acceptance: ${result}; evidence ${evidencePath.slice(root.length+1)}`);
if(result!=="PASS") process.exitCode=2;

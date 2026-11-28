import { spawnSync } from "node:child_process";
import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { createConnection } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inspectApiOrigin, inspectDatabaseTarget } from "../backend/api/scripts/p171-runtime-safety.mjs";

const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
const enabled=process.env.P174_RUNTIME_DOCTOR==="1";
const evidencePath=resolve(process.env.P174_EVIDENCE_FILE||"artifacts/p174-runtime-doctor-evidence.json");
if(!evidencePath.startsWith(root+"/")) throw new Error("P174 evidence path must remain inside the repository");
const checks=[];
const add=(name,status,details={})=>{checks.push({name,status,...details});console.log(`${status} ${name}${details.reason?` (${details.reason})`:""}`);};
const command=(name,args)=>{const r=spawnSync(name,args,{encoding:"utf8",timeout:10000,stdio:["ignore","pipe","pipe"]});return !r.error&&r.status===0;};
const exists=async path=>access(path,constants.R_OK).then(()=>true).catch(()=>false);
async function portOpen(port){
 return new Promise(resolveResult=>{
  const socket=createConnection({host:"127.0.0.1",port});
  const finish=value=>{socket.destroy();resolveResult(value);};
  socket.setTimeout(500);
  socket.once("connect",()=>finish(true));
  socket.once("error",()=>finish(false));
  socket.once("timeout",()=>finish(false));
 });
}
if(!enabled){console.log("SKIP: set P174_RUNTIME_DOCTOR=1 to run the local, read-only environment doctor.");process.exit(0);}
const rootPkg=JSON.parse(await readFile(resolve(root,"package.json"),"utf8"));
const apiPkg=JSON.parse(await readFile(resolve(root,"backend/api/package.json"),"utf8"));
const nodeMajor=Number(process.versions.node.split(".")[0]);
add("Node.js 22+",nodeMajor>=22?"PASS":"BLOCKED",{major:nodeMajor});
const pnpm=command("pnpm",["--version"]);
const corepack=command("corepack",["--version"]);
const docker=command("docker",["--version"]);
const compose=docker&&command("docker",["compose","version"]);
const psql=command("psql",["--version"]);
add("pnpm CLI",pnpm?"PASS":"BLOCKED",{reason:pnpm?undefined:"PNPM_NOT_INSTALLED"});
add("Corepack availability",corepack?"PASS":"BLOCKED",{reason:corepack?undefined:"COREPACK_NOT_INSTALLED"});
add("Docker CLI",docker?"PASS":"BLOCKED",{reason:docker?undefined:"DOCKER_NOT_INSTALLED"});
add("Docker Compose v2",compose?"PASS":"BLOCKED",{reason:compose?undefined:"DOCKER_COMPOSE_V2_NOT_AVAILABLE"});
add("PostgreSQL client",psql?"PASS":"BLOCKED",{reason:psql?undefined:"PSQL_NOT_INSTALLED"});
add("Repository package manager declaration",typeof rootPkg.packageManager==="string"&&rootPkg.packageManager.startsWith("pnpm@")?"PASS":"FAIL",{declared:rootPkg.packageManager||"missing"});
const lockfile=await exists(resolve(root,"pnpm-lock.yaml"));
add("pnpm lockfile",lockfile?"PASS":"BLOCKED",{reason:lockfile?undefined:"PNPM_LOCKFILE_MISSING_REPRODUCIBILITY_RISK"});
const migrations=(await readdir(resolve(root,"database/migrations"))).filter(n=>/^\d{12}-[a-z0-9-]+\.sql$/.test(n)).sort();
add("Ordered migration inventory",migrations.length===122?"PASS":"FAIL",{migrationCount:migrations.length});
const governanceMigrations=migrations.filter(n=>n.includes("evidence-provider-durable-governance")||n.includes("evidence-provider-governance-operations"));
add("GR-07 governance migration files",governanceMigrations.length===2?"PASS":"FAIL",{migrationFiles:governanceMigrations});
const dependencyPaths=["node_modules","backend/api/node_modules","apps/superadmin/node_modules"];
const deps=await Promise.all(dependencyPaths.map(p=>exists(resolve(root,p))));
for(let i=0;i<dependencyPaths.length;i++) add(`${dependencyPaths[i]} installed`,deps[i]?"PASS":"BLOCKED",{reason:deps[i]?undefined:"DEPENDENCIES_NOT_INSTALLED"});
const db=inspectDatabaseTarget(process.env.DATABASE_URL);
const dbUrl=process.env.DATABASE_URL?(()=>{try{return new URL(process.env.DATABASE_URL)}catch{return null}})():null;
const p173Db=db.ok&&dbUrl&&["localhost","127.0.0.1"].includes(dbUrl.hostname)&&dbUrl.port==="55432"&&db.database==="supermarket_p173_test";
add("P173 disposable database target",p173Db?"PASS":"BLOCKED",{reason:p173Db?undefined:(db.reason||"DATABASE_URL_NOT_EXACT_P173_TARGET")});
const api=inspectApiOrigin(process.env.P171_API_ORIGIN);
const apiUrl=process.env.P171_API_ORIGIN?(()=>{try{return new URL(process.env.P171_API_ORIGIN)}catch{return null}})():null;
const p173Api=api.ok&&apiUrl&&["localhost","127.0.0.1"].includes(apiUrl.hostname)&&apiUrl.port==="8080";
add("Local disposable API origin",p173Api?"PASS":"BLOCKED",{reason:p173Api?undefined:(api.reason||"API_ORIGIN_NOT_LOCAL_8080")});
const tokens=["P169_TOKEN_NO_PLATFORM_PERMISSION","P169_TOKEN_PLATFORM_READ","P169_TOKEN_NO_MFA","P169_TOKEN_EXPIRED_MFA","P169_TOKEN_RECENT_MFA_NO_PERMISSION"];
const missingTokens=tokens.filter(k=>!process.env[k]);
add("P169 authenticated test sessions",missingTokens.length===0?"PASS":"BLOCKED",{missingCount:missingTokens.length});
const pgPort=await portOpen(55432),redisPort=await portOpen(56379),apiPort=await portOpen(8080);
add("Disposable PostgreSQL port 55432",pgPort?"PASS":"BLOCKED",{reason:pgPort?undefined:"PORT_NOT_LISTENING"});
add("Disposable Redis port 56379",redisPort?"PASS":"BLOCKED",{reason:redisPort?undefined:"PORT_NOT_LISTENING"});
add("API port 8080",apiPort?"PASS":"BLOCKED",{reason:apiPort?undefined:"PORT_NOT_LISTENING"});
let apiHealth=false;
if(p173Api){
 try{const r=await fetch(new URL("/health/live",api.origin),{signal:AbortSignal.timeout(3000)});apiHealth=r.status===200;add("API /health/live",apiHealth?"PASS":"BLOCKED",{httpStatus:r.status});}
 catch{add("API /health/live","BLOCKED",{reason:"UNREACHABLE_OR_TIMEOUT"});}
}else add("API /health/live","BLOCKED",{reason:"SAFE_LOCAL_API_ORIGIN_NOT_CONFIGURED"});
const evidence={phase:"P174",kind:"read-only-runtime-prerequisite-doctor",target:"disposable",checkedAt:new Date().toISOString(),checks,result:checks.some(x=>x.status==="FAIL")?"FAIL":checks.every(x=>x.status==="PASS")?"READY":"BLOCKED",secretsCaptured:false,databaseMutations:false,migrationsApplied:false,productionActivationEnabled:false};
await mkdir(dirname(evidencePath),{recursive:true});
await writeFile(evidencePath,JSON.stringify(evidence,null,2)+"\n",{mode:0o600});
console.log(`P174 sanitized doctor evidence: ${evidencePath.slice(root.length+1)}`);
console.log(`P174 runtime prerequisite status: ${evidence.result}`);
if(evidence.result!=="READY") process.exitCode=2;

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const exists=p=>fs.existsSync(path.join(root,p));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
if(process.env.P190_LOCKFILE_GENERATION!=="1"){
 console.log("BLOCKED: set P190_LOCKFILE_GENERATION=1 only after P190 owner authorization, P182 approval and P180 prerequisites.");
 process.exit(2);
}
const auth=spawnSync(process.execPath,[path.join(root,"scripts/p190-validate-generation-authorization.mjs")],{cwd:root,encoding:"utf8"});
if(auth.status!==0)throw new Error("P190 generation authorization validation failed; no registry access attempted.");
const p182=spawnSync(process.execPath,[path.join(root,"scripts/p182-validate-dependency-review.mjs")],{cwd:root,encoding:"utf8"});
if(p182.status!==0)throw new Error("P182 owner dependency review is not approved.");
if(exists("pnpm-lock.yaml"))throw new Error("pnpm-lock.yaml already exists. Refusing overwrite; use a separately reviewed backup/migration procedure.");
const approval=JSON.parse(fs.readFileSync(path.join(root,"artifacts/p190-lockfile-generation-authorization.json"),"utf8"));
const command=process.platform==="win32"?"corepack.cmd":"corepack";
const args=["pnpm@10.0.0","install","--lockfile-only","--ignore-scripts","--config.registry="+approval.registryOrigin];
const result=spawnSync(command,args,{cwd:root,encoding:"utf8",stdio:"inherit",env:{...process.env,npm_config_ignore_scripts:"true"},timeout:30*60*1000,maxBuffer:16*1024*1024});
const lockPresent=exists("pnpm-lock.yaml");
const record={
 phase:"P190",operation:"lockfile-only-generation",completedAt:new Date().toISOString(),
 authorizationSha256:hash("artifacts/p190-lockfile-generation-authorization.json"),
 dependencyDecisionsSha256:hash("artifacts/p182-dependency-review-approval.json"),
 dependencyInventorySha256:hash("artifacts/p182-dependency-review-inventory.json"),
 registryOrigin:approval.registryOrigin,packageManager:"pnpm@10.0.0",
 command:"corepack pnpm@10.0.0 install --lockfile-only --ignore-scripts --config.registry=<approved-origin>",
 lifecycleScripts:"DISABLED",exitCode:result.status??null,
 lockfilePresent:lockPresent,lockfileSha256:lockPresent?hash("pnpm-lock.yaml"):null,
 outcome:result.status===0&&lockPresent?"GENERATED_PENDING_REVIEW":"FAILED",
 error:result.error?.message??null
};
fs.writeFileSync(path.join(root,"artifacts/p190-lockfile-generation-record.json"),JSON.stringify(record,null,2)+"\n");
if(result.error||result.status!==0||!lockPresent)process.exit(1);
console.log("Lockfile generated. It is NOT approved; complete P180 review against its exact SHA-256 before installation.");

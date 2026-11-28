import os from "node:os";
import fs from "node:fs";
import {spawnSync} from "node:child_process";

const probe=(command,args=["--version"])=>{
 const result=spawnSync(command,args,{encoding:"utf8",timeout:5000,windowsHide:true});
 return {available:!result.error&&result.status===0,version:(result.stdout||result.stderr||"").trim().split("\n")[0].slice(0,160)||null};
};
export function collectRunnerDiagnostics({env=process.env,platform=process.platform,arch=process.arch,nodeVersion=process.version,cpuCount=os.cpus().length,totalMemory=os.totalmem(),freeMemory=os.freemem(),cwd=process.cwd(),commandProbe=probe}={}){
 let disk=null;
 try{const stat=fs.statfsSync(cwd);disk={totalBytes:Number(stat.blocks)*Number(stat.bsize),availableBytes:Number(stat.bavail)*Number(stat.bsize)};}catch{}
 const isActions=env.GITHUB_ACTIONS==="true";
 return {
  schemaVersion:1,
  environment:isActions?"github-actions":env.CI?"ci":"local",
  runner:{os:env.RUNNER_OS??platform,arch:env.RUNNER_ARCH??arch,namePresent:Boolean(env.RUNNER_NAME),labelsPresent:Boolean(env.RUNNER_TRACKING_ID)},
  runtime:{node:nodeVersion,cpuCount,totalMemoryBytes:totalMemory,freeMemoryBytes:freeMemory,disk},
  tools:{pnpm:commandProbe("pnpm"),docker:commandProbe("docker"),psql:commandProbe("psql"),pgDump:commandProbe("pg_dump"),pgRestore:commandProbe("pg_restore")},
  safety:{secretValuesCollected:false,githubTokenCollected:false,environmentValuesCollected:false},
  hints:!isActions?["Not running on a GitHub-hosted runner; CI-only capabilities may be absent."]:[],
  generatedAt:new Date().toISOString()
 };
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const report=collectRunnerDiagnostics();const json=JSON.stringify(report,null,2);console.log(json);
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,"\n### Runner diagnostics\n\n```json\n"+json+"\n```\n");
}

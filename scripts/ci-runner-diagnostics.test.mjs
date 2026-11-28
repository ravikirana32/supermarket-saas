import test from "node:test";
import assert from "node:assert/strict";
import {collectRunnerDiagnostics} from "./ci-runner-diagnostics.mjs";
test("P232 reports runner/runtime capacity without collecting secret values",()=>{
 const report=collectRunnerDiagnostics({env:{GITHUB_ACTIONS:"true",RUNNER_OS:"Linux",RUNNER_ARCH:"X64",RUNNER_NAME:"hosted",GITHUB_TOKEN:"do-not-copy"},cpuCount:4,totalMemory:8192,freeMemory:4096,commandProbe:()=>({available:true,version:"v1"})});
 assert.equal(report.environment,"github-actions");
 assert.equal(report.runner.os,"Linux");
 assert.equal(report.runtime.cpuCount,4);
 assert.equal(report.tools.pnpm.available,true);
 assert.deepEqual(report.safety,{secretValuesCollected:false,githubTokenCollected:false,environmentValuesCollected:false});
 assert.equal(JSON.stringify(report).includes("do-not-copy"),false);
});
test("P232 identifies local execution and tolerates unavailable filesystem metrics",()=>{
 const report=collectRunnerDiagnostics({env:{},cwd:"/missing",commandProbe:()=>({available:false,version:null})});
 assert.equal(report.environment,"local");
 assert.equal(report.runtime.disk,null);
 assert.equal(report.tools.docker.available,false);
});

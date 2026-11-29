import test from "node:test";import assert from "node:assert/strict";import {evaluatePerformanceEvidence} from "./p245-performance-capacity.mjs";
const budget={healthEndpoint:{p95MaxMs:100,p99MaxMs:200,maxErrorRate:0}};
const report={phase:"P227",requests:100,failed:0,errorRate:0,latencyMs:{p95:40,p99:70}};
test("P245 accepts measured evidence within all latency and error budgets",()=>assert.equal(evaluatePerformanceEvidence(report,budget).valid,true));
test("P245 rejects p95/p99 budget regressions and errors",()=>{const r=evaluatePerformanceEvidence({...report,failed:1,errorRate:.01,latencyMs:{p95:120,p99:240}},budget);assert.ok(r.errors.includes("REQUEST_FAILURES_PRESENT"));assert.ok(r.errors.includes("P95_LATENCY_BUDGET_EXCEEDED"));assert.ok(r.errors.includes("P99_LATENCY_BUDGET_EXCEEDED"));});
test("P245 rejects missing or malformed load evidence",()=>assert.equal(evaluatePerformanceEvidence({phase:"P227",requests:0},budget).valid,false));

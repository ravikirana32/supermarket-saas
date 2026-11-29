import test from "node:test";
import assert from "node:assert/strict";
import { buildRunnerRecoveryReport, classifyRunnerJob, collectRunnerRecovery } from "./p235-actions-runner-recovery.mjs";

const now = Date.parse("2026-11-29T03:00:00.000Z");

test("P235 identifies a completed job that failed before runner allocation", () => {
  const result = classifyRunnerJob({ id: 1, name: "quality", status: "completed", conclusion: "failure", runner_id: 0, steps: [] }, { now });
  assert.equal(result.classification, "RUNNER_ALLOCATION_FAILURE");
  assert.equal(result.completedSteps, 0);
  assert.equal(result.runnerAssigned, false);
});

test("P235 distinguishes an old queue stall from a recent queued job", () => {
  const old = classifyRunnerJob({ id: 2, name: "old", status: "queued", steps: [] }, { now, runCreatedAt: "2026-11-29T02:30:00.000Z", queueThresholdMinutes: 15 });
  const recent = classifyRunnerJob({ id: 3, name: "recent", status: "queued", steps: [] }, { now, runCreatedAt: "2026-11-29T02:59:00.000Z", queueThresholdMinutes: 15 });
  assert.equal(old.classification, "RUNNER_QUEUE_STALL");
  assert.equal(recent.classification, "WAITING_FOR_RUNNER");
});

test("P235 does not confuse a code/test failure with runner allocation failure", () => {
  const result = classifyRunnerJob({ id: 4, name: "tests", status: "completed", conclusion: "failure", runner_id: 99, steps: [{ name: "test", status: "completed" }] }, { now });
  assert.equal(result.classification, "EXECUTED_ON_RUNNER");
  assert.equal(result.completedSteps, 1);
});

test("P235 builds aggregate counts without exposing runner environment or secrets", () => {
  const report = buildRunnerRecoveryReport({
    repository: "owner/repo",
    runs: [{ id: 10, name: "Quality", status: "completed", conclusion: "failure", created_at: "2026-11-29T02:00:00Z", html_url: "https://github.com/owner/repo/actions/runs/10" }],
    jobsByRun: { "10": [{ id: 11, name: "job", status: "completed", conclusion: "failure", runner_id: 0, steps: [] }] },
    now
  });
  assert.equal(report.phase, "P235");
  assert.equal(report.counts.RUNNER_ALLOCATION_FAILURE, 1);
  assert.equal(JSON.stringify(report).includes("GITHUB_TOKEN"), false);
  assert.equal(JSON.stringify(report).includes("runner_name"), false);
});

test("P235 fetches workflow runs and job details using read-only API requests", async () => {
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url, authorization: options.headers.Authorization, version: options.headers["X-GitHub-Api-Version"] });
    const body = url.endsWith("/actions/runs?branch=main&per_page=2")
      ? { workflow_runs: [{ id: 22, name: "Quality", status: "queued", created_at: "2026-11-29T02:00:00Z" }] }
      : { jobs: [{ id: 23, name: "app", status: "queued", steps: [] }] };
    return { ok: true, status: 200, json: async () => body };
  };
  const report = await collectRunnerRecovery({ repository: "owner/repo", token: "test-token", lookback: 2, fetchImpl: fakeFetch, now });
  assert.equal(report.runCount, 1);
  assert.equal(report.jobCount, 1);
  assert.equal(report.counts.RUNNER_QUEUE_STALL, 1);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.authorization === "Bearer test-token"));
  assert.ok(calls.every((call) => call.version === "2022-11-28"));
});

test("P235 rejects malformed repository and missing credentials before network access", async () => {
  await assert.rejects(() => collectRunnerRecovery({ repository: "bad", token: "x" }), /owner\/repository/);
  await assert.rejects(() => collectRunnerRecovery({ repository: "owner/repo", token: "" }), /GH_TOKEN or GITHUB_TOKEN/);
});

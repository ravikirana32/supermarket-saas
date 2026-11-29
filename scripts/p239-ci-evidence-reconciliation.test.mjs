import test from "node:test";
import assert from "node:assert/strict";
import { reconcileWorkflowRuns } from "./p239-ci-evidence-reconciliation.mjs";

const run = (id, status, conclusion, sha = "a".repeat(40)) => ({
  id, name: "Supermarket SaaS quality gates", head_branch: "main", head_sha: sha,
  status, conclusion, event: "push", created_at: "2026-11-29T00:00:00Z",
  updated_at: "2026-11-29T00:01:00Z", html_url: "https://github.com/example/repo/actions/runs/" + id
});
test("P239 chooses latest workflow run and reports pass", () => {
  const report = reconcileWorkflowRuns({ workflow_runs: [run(1, "completed", "failure"), run(2, "completed", "success")] });
  assert.equal(report.decision, "LATEST_RUN_PASSED");
  assert.equal(report.latest.id, 2);
  assert.equal(report.failedCount, 1);
});
test("P239 never treats queued or running workflows as passing", () => {
  const report = reconcileWorkflowRuns({ workflow_runs: [run(3, "in_progress", null)] });
  assert.equal(report.decision, "RUN_IN_PROGRESS");
});
test("P239 distinguishes missing evidence and ignores other branches/workflows", () => {
  assert.equal(reconcileWorkflowRuns({ workflow_runs: [] }).decision, "NO_WORKFLOW_EVIDENCE");
  const report = reconcileWorkflowRuns({ workflow_runs: [
    {...run(4, "completed", "success"), head_branch: "feature"},
    {...run(5, "completed", "success"), name: "Other workflow"}
  ]});
  assert.equal(report.totalRuns, 0);
});
test("P239 rejects malformed Actions payload", () => {
  assert.throws(() => reconcileWorkflowRuns({ runs: [] }), /WORKFLOW_RUNS_PAYLOAD_INVALID/);
});

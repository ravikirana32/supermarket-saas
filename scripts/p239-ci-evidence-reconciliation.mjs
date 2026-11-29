import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REQUIRED = ["Supermarket SaaS quality gates"];
export function reconcileWorkflowRuns(payload, branch = "main") {
  const runs = Array.isArray(payload?.workflow_runs) ? payload.workflow_runs : null;
  if (!runs) throw new Error("WORKFLOW_RUNS_PAYLOAD_INVALID");
  const relevant = runs.filter(run => run?.head_branch === branch && run?.name && REQUIRED.includes(run.name));
  const normalized = relevant.map(run => ({
    id: Number(run.id),
    name: String(run.name),
    headSha: String(run.head_sha ?? ""),
    status: String(run.status ?? "unknown"),
    conclusion: run.conclusion == null ? null : String(run.conclusion),
    event: String(run.event ?? "unknown"),
    createdAt: String(run.created_at ?? ""),
    updatedAt: String(run.updated_at ?? ""),
    url: String(run.html_url ?? "")
  })).sort((a, b) => b.id - a.id);
  const latestBySha = new Map();
  for (const run of normalized) {
    if (run.headSha && !latestBySha.has(run.headSha)) latestBySha.set(run.headSha, run);
  }
  const latest = normalized[0] ?? null;
  const failed = normalized.filter(run => run.status === "completed" && run.conclusion !== "success");
  const inProgress = normalized.filter(run => run.status !== "completed");
  return {
    phase: "P239",
    branch,
    totalRuns: normalized.length,
    latest,
    failedCount: failed.length,
    inProgressCount: inProgress.length,
    failed: failed.slice(0, 20),
    latestBySha: [...latestBySha.values()].slice(0, 20),
    decision: !latest ? "NO_WORKFLOW_EVIDENCE" :
      latest.status !== "completed" ? "RUN_IN_PROGRESS" :
      latest.conclusion === "success" ? "LATEST_RUN_PASSED" : "LATEST_RUN_FAILED"
  };
}

async function fetchRuns() {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
  if (!repository || !token) throw new Error("GITHUB_REPOSITORY_AND_TOKEN_REQUIRED");
  const branch = process.env.P239_BRANCH ?? "main";
  const url = new URL("https://api.github.com/repos/" + repository + "/actions/runs");
  url.searchParams.set("branch", branch);
  url.searchParams.set("per_page", "50");
  const response = await fetch(url, { headers: { authorization: "Bearer " + token, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" } });
  if (!response.ok) throw new Error("GITHUB_ACTIONS_API_HTTP_" + response.status);
  return { payload: await response.json(), branch };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const input = args.indexOf("--input");
    const output = args.indexOf("--output");
    const branch = process.env.P239_BRANCH ?? "main";
    let payload;
    let actualBranch = branch;
    if (input >= 0) payload = JSON.parse(fs.readFileSync(args[input + 1], "utf8"));
    else ({ payload, branch: actualBranch } = await fetchRuns());
    const report = reconcileWorkflowRuns(payload, actualBranch);
    const json = JSON.stringify(report, null, 2);
    console.log(json);
    if (output >= 0 && args[output + 1]) fs.writeFileSync(path.resolve(args[output + 1]), json + "\n", { mode: 0o600 });
    if (args.includes("--strict") && report.decision !== "LATEST_RUN_PASSED") process.exitCode = 1;
  } catch (error) {
    console.error("P239_CI_EVIDENCE_RECONCILIATION_ERROR", error.message);
    process.exitCode = 1;
  }
}

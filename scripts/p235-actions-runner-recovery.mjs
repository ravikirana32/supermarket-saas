import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API_VERSION = "2022-11-28";
const DEFAULT_LOOKBACK = 20;
const DEFAULT_QUEUE_THRESHOLD_MINUTES = 15;

function safeInteger(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export function classifyRunnerJob(job, { now = Date.now(), queueThresholdMinutes = DEFAULT_QUEUE_THRESHOLD_MINUTES, runCreatedAt = null } = {}) {
  const steps = Array.isArray(job?.steps) ? job.steps : [];
  const completedSteps = steps.filter((step) => step?.status === "completed").length;
  const runnerId = Number(job?.runner_id);
  const runnerAssigned = Number.isInteger(runnerId) && runnerId > 0;
  const status = String(job?.status ?? "unknown");
  const conclusion = job?.conclusion ?? null;
  const startedAt = job?.started_at ? Date.parse(job.started_at) : null;
  const createdAt = runCreatedAt ? Date.parse(runCreatedAt) : null;
  const referenceTime = Number.isFinite(startedAt) ? startedAt : createdAt;
  const ageMinutes = Number.isFinite(referenceTime) ? Math.max(0, (now - referenceTime) / 60000) : null;

  let classification;
  if (runnerAssigned && completedSteps > 0) classification = "EXECUTED_ON_RUNNER";
  else if (runnerAssigned) classification = "RUNNER_ASSIGNED_NO_STEPS";
  else if (status === "completed" && conclusion === "failure" && completedSteps === 0) classification = "RUNNER_ALLOCATION_FAILURE";
  else if (["queued", "requested", "pending", "waiting"].includes(status)) {
    classification = ageMinutes !== null && ageMinutes >= queueThresholdMinutes ? "RUNNER_QUEUE_STALL" : "WAITING_FOR_RUNNER";
  } else if (status === "in_progress") {
    classification = ageMinutes !== null && ageMinutes >= queueThresholdMinutes ? "RUNNER_QUEUE_STALL" : "WAITING_FOR_RUNNER";
  } else if (status === "completed" && completedSteps === 0) classification = "NOT_EXECUTED";
  else classification = "UNKNOWN";

  return {
    jobId: Number.isInteger(job?.id) ? job.id : null,
    name: String(job?.name ?? "unnamed job").slice(0, 200),
    status,
    conclusion,
    runnerAssigned,
    completedSteps,
    classification,
    ageMinutes: ageMinutes === null ? null : Math.round(ageMinutes * 10) / 10,
    htmlUrl: typeof job?.html_url === "string" ? job.html_url : null
  };
}

export function buildRunnerRecoveryReport({ repository, branch = "main", runs = [], jobsByRun = {}, now = Date.now(), queueThresholdMinutes = DEFAULT_QUEUE_THRESHOLD_MINUTES }) {
  const runReports = runs.map((run) => {
    const jobs = (jobsByRun[String(run.id)] ?? []).map((job) => classifyRunnerJob(job, { now, queueThresholdMinutes, runCreatedAt: run.created_at }));
    return {
      runId: Number.isInteger(run.id) ? run.id : null,
      workflow: String(run.name ?? "unnamed workflow").slice(0, 200),
      event: String(run.event ?? "unknown"),
      status: String(run.status ?? "unknown"),
      conclusion: run.conclusion ?? null,
      createdAt: run.created_at ?? null,
      updatedAt: run.updated_at ?? null,
      htmlUrl: typeof run.html_url === "string" ? run.html_url : null,
      jobs
    };
  });
  const allJobs = runReports.flatMap((run) => run.jobs);
  const counts = Object.fromEntries([
    "RUNNER_ALLOCATION_FAILURE",
    "RUNNER_QUEUE_STALL",
    "WAITING_FOR_RUNNER",
    "RUNNER_ASSIGNED_NO_STEPS",
    "EXECUTED_ON_RUNNER",
    "NOT_EXECUTED",
    "UNKNOWN"
  ].map((key) => [key, allJobs.filter((job) => job.classification === key).length]));
  return {
    schemaVersion: 1,
    phase: "P235",
    repository,
    branch,
    generatedAt: new Date(now).toISOString(),
    queueThresholdMinutes,
    runCount: runReports.length,
    jobCount: allJobs.length,
    counts,
    recommendedActions: [
      "RUNNER_ALLOCATION_FAILURE: inspect repository Actions settings, billing/usage limits, organization policy and GitHub service status; rerun only after the upstream cause is cleared.",
      "RUNNER_QUEUE_STALL: inspect available hosted/self-hosted runner capacity, runner group access and concurrency limits.",
      "RUNNER_ASSIGNED_NO_STEPS: inspect job initialization, runner service health and workflow preparation logs.",
      "EXECUTED_ON_RUNNER: use the failing step logs for code-level remediation; do not classify it as a runner-allocation failure."
    ],
    runs: runReports
  };
}

async function githubJson(url, token, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": API_VERSION
    }
  });
  if (!response.ok) throw new Error(`GitHub API request failed with HTTP ${response.status}`);
  return response.json();
}

export async function collectRunnerRecovery({ repository, token, branch = "main", lookback = DEFAULT_LOOKBACK, queueThresholdMinutes = DEFAULT_QUEUE_THRESHOLD_MINUTES, fetchImpl = fetch, now = Date.now(), apiUrl = "https://api.github.com" }) {
  if (!/^[^/\s]+\/[^/\s]+$/.test(repository ?? "")) throw new Error("GITHUB_REPOSITORY must use owner/repository format");
  if (!token) throw new Error("GH_TOKEN or GITHUB_TOKEN is required");
  const count = safeInteger(lookback, DEFAULT_LOOKBACK, 1, 100);
  const threshold = safeInteger(queueThresholdMinutes, DEFAULT_QUEUE_THRESHOLD_MINUTES, 1, 240);
  const root = apiUrl.replace(/\/$/, "");
  const encodedRepo = repository.split("/").map(encodeURIComponent).join("/");
  const runsPayload = await githubJson(`${root}/repos/${encodedRepo}/actions/runs?branch=${encodeURIComponent(branch)}&per_page=${count}`, token, fetchImpl);
  const runs = Array.isArray(runsPayload.workflow_runs) ? runsPayload.workflow_runs : [];
  const jobsByRun = {};
  for (let offset = 0; offset < runs.length; offset += 4) {
    const batch = runs.slice(offset, offset + 4);
    const results = await Promise.all(batch.map(async (run) => {
      const payload = await githubJson(`${root}/repos/${encodedRepo}/actions/runs/${run.id}/jobs?per_page=100`, token, fetchImpl);
      return [String(run.id), Array.isArray(payload.jobs) ? payload.jobs : []];
    }));
    for (const [runId, jobs] of results) jobsByRun[runId] = jobs;
  }
  return buildRunnerRecoveryReport({ repository, branch, runs, jobsByRun, now, queueThresholdMinutes: threshold });
}

function parseArgs(argv) {
  const args = { lookback: DEFAULT_LOOKBACK, queueThresholdMinutes: DEFAULT_QUEUE_THRESHOLD_MINUTES, output: null, branch: process.env.GITHUB_REF_NAME ?? "main" };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--lookback") args.lookback = argv[++index];
    else if (value === "--queue-threshold-minutes") args.queueThresholdMinutes = argv[++index];
    else if (value === "--branch") args.branch = argv[++index];
    else if (value === "--output") args.output = argv[++index];
    else if (value === "--help") args.help = true;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write("Usage: node scripts/p235-actions-runner-recovery.mjs [--branch main] [--lookback 20] [--queue-threshold-minutes 15] [--output report.json]\n");
    return;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
  let report;
  try {
    report = await collectRunnerRecovery({
      repository,
      token,
      branch: args.branch,
      lookback: args.lookback,
      queueThresholdMinutes: args.queueThresholdMinutes
    });
  } catch (error) {
    report = {
      schemaVersion: 1,
      phase: "P235",
      repository: repository ?? null,
      branch: args.branch,
      generatedAt: new Date().toISOString(),
      collectionStatus: "UNAVAILABLE",
      error: String(error?.message ?? "Unknown collection error").slice(0, 240),
      counts: {},
      runs: []
    };
  }
  const json = JSON.stringify(report, null, 2) + "\n";
  if (args.output) {
    const outputPath = path.resolve(args.output);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, json, { mode: 0o600 });
  }
  process.stdout.write(json);
  if (report.collectionStatus === "UNAVAILABLE" && process.argv.includes("--strict")) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  await main();
}

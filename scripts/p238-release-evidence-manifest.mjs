import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function safeFile(root, relativePath) {
  if (typeof relativePath !== "string" || !relativePath.trim() || path.isAbsolute(relativePath)) {
    throw new Error("EVIDENCE_PATH_INVALID");
  }
  const normalized = relativePath.split(path.sep).join("/");
  if (normalized.split("/").some(part => part === ".." || part === "." || !part)) {
    throw new Error("EVIDENCE_PATH_TRAVERSAL_OR_NONCANONICAL");
  }
  const absolute = path.resolve(root, normalized);
  const base = path.resolve(root) + path.sep;
  if (!absolute.startsWith(base)) throw new Error("EVIDENCE_PATH_OUTSIDE_ROOT");
  const stat = fs.lstatSync(absolute);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("EVIDENCE_NOT_REGULAR_FILE");
  return { absolute, normalized, stat };
}

function digestPayload(manifest) {
  return JSON.stringify({
    schemaVersion: manifest.schemaVersion,
    sourceCommit: manifest.sourceCommit,
    workflow: manifest.workflow,
    artifacts: manifest.artifacts
  });
}

export function createEvidenceManifest({ root = process.cwd(), files, sourceCommit = null, workflow = {} }) {
  if (!Array.isArray(files) || files.length === 0) throw new Error("EVIDENCE_FILES_REQUIRED");
  if (sourceCommit !== null && !/^[a-f0-9]{40}$/i.test(sourceCommit)) throw new Error("SOURCE_COMMIT_INVALID");
  const seen = new Set();
  const artifacts = files.map(file => {
    const resolved = safeFile(root, file);
    if (seen.has(resolved.normalized)) throw new Error("EVIDENCE_FILE_DUPLICATE");
    seen.add(resolved.normalized);
    const bytes = fs.readFileSync(resolved.absolute);
    return {
      path: resolved.normalized,
      bytes: bytes.length,
      sha256: sha256(bytes)
    };
  }).sort((a, b) => a.path.localeCompare(b.path));
  const manifest = {
    schemaVersion: 1,
    evidenceKind: "source-and-ci-contract-provenance",
    sourceCommit,
    workflow: {
      name: String(workflow.name ?? "local"),
      runId: workflow.runId ? String(workflow.runId) : null,
      runAttempt: workflow.runAttempt ? String(workflow.runAttempt) : null,
      ref: workflow.ref ? String(workflow.ref) : null
    },
    artifacts,
    manifestSha256: null,
    generatedAt: new Date().toISOString()
  };
  manifest.manifestSha256 = sha256(digestPayload(manifest));
  return manifest;
}

export function verifyEvidenceManifest(manifest, root = process.cwd()) {
  const errors = [];
  if (!manifest || manifest.schemaVersion !== 1 || manifest.evidenceKind !== "source-and-ci-contract-provenance") {
    errors.push("EVIDENCE_SCHEMA_INVALID");
  }
  if (!Array.isArray(manifest?.artifacts) || manifest.artifacts.length === 0) errors.push("EVIDENCE_ARTIFACTS_MISSING");
  if (manifest?.sourceCommit !== null && !/^[a-f0-9]{40}$/i.test(manifest?.sourceCommit ?? "")) errors.push("SOURCE_COMMIT_INVALID");
  if (manifest?.manifestSha256 !== sha256(digestPayload(manifest ?? {}))) errors.push("MANIFEST_DIGEST_MISMATCH");
  const seen = new Set();
  for (const item of manifest?.artifacts ?? []) {
    try {
      const resolved = safeFile(root, item.path);
      if (seen.has(resolved.normalized)) errors.push("EVIDENCE_FILE_DUPLICATE:" + item.path);
      seen.add(resolved.normalized);
      const bytes = fs.readFileSync(resolved.absolute);
      if (bytes.length !== item.bytes) errors.push("EVIDENCE_SIZE_MISMATCH:" + item.path);
      if (sha256(bytes) !== item.sha256) errors.push("EVIDENCE_CHECKSUM_MISMATCH:" + item.path);
    } catch (error) {
      errors.push(String(error.message).split(":")[0] + ":" + String(item?.path ?? ""));
    }
  }
  return { phase: "P238", valid: errors.length === 0, artifactCount: manifest?.artifacts?.length ?? 0, errors };
}

function parseArgs(argv) {
  const result = { mode: null, output: null, manifest: null, files: [] };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--create") result.mode = "create";
    else if (arg === "--verify") { result.mode = "verify"; result.manifest = argv[++index]; }
    else if (arg === "--output") result.output = argv[++index];
    else if (arg === "--file") result.files.push(argv[++index]);
    else throw new Error("ARGUMENT_UNSUPPORTED:" + arg);
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.mode === "create") {
      const manifest = createEvidenceManifest({
        files: args.files,
        sourceCommit: process.env.GITHUB_SHA ?? null,
        workflow: {
          name: process.env.GITHUB_WORKFLOW ?? "local",
          runId: process.env.GITHUB_RUN_ID ?? null,
          runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
          ref: process.env.GITHUB_REF ?? null
        }
      });
      const output = JSON.stringify(manifest, null, 2) + "\n";
      if (args.output) fs.writeFileSync(path.resolve(args.output), output, { mode: 0o600 });
      console.log(output);
    } else if (args.mode === "verify" && args.manifest) {
      const manifest = JSON.parse(fs.readFileSync(path.resolve(args.manifest), "utf8"));
      const report = verifyEvidenceManifest(manifest);
      console.log(JSON.stringify(report, null, 2));
      if (!report.valid) process.exitCode = 1;
    } else throw new Error("USAGE: --create --output FILE --file PATH... | --verify MANIFEST");
  } catch (error) {
    console.error("P238_EVIDENCE_MANIFEST_ERROR", error.message);
    process.exitCode = 1;
  }
}

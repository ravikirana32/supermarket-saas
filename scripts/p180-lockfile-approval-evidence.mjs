#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidencePath = path.join(root, 'artifacts/p180-lockfile-approval-evidence.json');
const lockPath = path.join(root, 'pnpm-lock.yaml');
const errors = [];
const warnings = [];
const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const credentialPattern = /:\/\/[^\s/\"',:@]+:[^\s/\"',@]+@|(?:_authToken|password|authorization)\s*[:=]/i;

function fail(message) { errors.push(message); }
function requiredString(obj, key, label = key) {
  if (typeof obj?.[key] !== 'string' || !obj[key].trim()) fail(`${label} is required`);
}
function check() {
  if (!fs.existsSync(evidencePath)) {
    fail('Approval evidence file is missing');
    return;
  }
  if (!fs.existsSync(lockPath)) {
    fail('pnpm-lock.yaml is missing; approval cannot be bound to a lockfile');
    return;
  }
  let evidence;
  try { evidence = JSON.parse(fs.readFileSync(evidencePath, 'utf8')); }
  catch { fail('Approval evidence is not valid JSON'); return; }

  const inventoryPath = path.join(root, 'artifacts/p182-dependency-review-inventory.json');
  let inventory = null;
  try { inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8')); }
  catch { fail('P182 dependency inventory is missing or invalid'); }
  if (inventory) {
    const expected = (inventory.sharedDependencySpecDrifts ?? []).map(x => x.name).sort();
    const actual = Array.isArray(evidence.reviewedDependencyDifferences)
      ? evidence.reviewedDependencyDifferences.map(x => x?.package).sort() : [];
    if (actual.length !== expected.length || new Set(actual).size !== actual.length ||
      expected.some((name, index) => actual[index] !== name))
      fail('reviewedDependencyDifferences must contain exactly one decision for every current P182 dependency drift');
  }
  if (evidence.schemaVersion !== 1) fail('schemaVersion must be 1');
  requiredString(evidence, 'reviewedBy');
  requiredString(evidence, 'reviewedAt');
  requiredString(evidence, 'changeReference');
  requiredString(evidence, 'packageManager');
  requiredString(evidence, 'registryOrigin');
  requiredString(evidence, 'lockfileSha256');
  if (evidence.packageManager !== 'pnpm@10.0.0') fail('packageManager must equal pinned pnpm@10.0.0');
  if (evidence.reviewStatus !== 'approved') fail('reviewStatus must be approved');
  if (!Array.isArray(evidence.reviewedDependencyDifferences) || evidence.reviewedDependencyDifferences.length < 1)
    fail('reviewedDependencyDifferences must contain at least one reviewed item or an explicit no-differences entry');
  if (evidence.securityReview !== true) fail('securityReview must be true');
  if (evidence.lifecycleScriptsReview !== true) fail('lifecycleScriptsReview must be true');
  if (evidence.licenseReview !== true) fail('licenseReview must be true');
  if (evidence.rollbackPlanConfirmed !== true) fail('rollbackPlanConfirmed must be true');
  if (evidence.registryOrigin) {
    try {
      const url = new URL(evidence.registryOrigin);
      if (url.protocol !== 'https:') fail('registryOrigin must use HTTPS');
      if (url.username || url.password) fail('registryOrigin must not contain credentials');
      if (url.pathname !== '/' && url.pathname !== '') fail('registryOrigin must be an origin without a path');
      if (url.search || url.hash) fail('registryOrigin must not contain query or fragment components');
    } catch { fail('registryOrigin must be a valid HTTPS URL'); }
  }
  const lockBytes = fs.readFileSync(lockPath);
  const lockHash = sha256(lockBytes);
  if (!/^[a-f0-9]{64}$/.test(evidence.lockfileSha256 || '')) fail('lockfileSha256 must be a lowercase SHA-256 digest');
  if (evidence.lockfileSha256 !== lockHash) fail('lockfileSha256 does not match current pnpm-lock.yaml');
  if (credentialPattern.test(lockBytes.toString('utf8'))) fail('Potential credentials detected in lockfile; remove them and rotate exposed secrets');
  if (credentialPattern.test(JSON.stringify(evidence))) fail('Potential credentials detected in approval evidence');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(evidence.reviewedAt || '') || Number.isNaN(Date.parse(evidence.reviewedAt))) fail('reviewedAt must be a valid timezone-qualified ISO-8601 timestamp');
  if (evidence.reviewedDependencyDifferences?.some(x => !x || typeof x.package !== 'string' || !x.package.trim() || typeof x.decision !== 'string' || !x.decision.trim()))
    fail('Each dependency review entry must include package and decision');
}
check();
const result = {
  phase: 'P180',
  check: 'lockfile-approval-evidence',
  status: errors.length ? 'BLOCKED' : 'PASS',
  lockfilePresent: fs.existsSync(lockPath),
  evidencePresent: fs.existsSync(evidencePath),
  errors,
  warnings,
  generatedAt: new Date().toISOString()
};
console.log(JSON.stringify(result, null, 2));
process.exit(errors.length ? 2 : 0);

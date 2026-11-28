#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checks = [
  ['approval validator exists', fs.existsSync(path.join(root, 'scripts/p180-lockfile-approval-evidence.mjs'))],
  ['approval evidence template exists', fs.existsSync(path.join(root, 'artifacts/p180-lockfile-approval-evidence.template.json'))],
  ['review checklist exists', fs.existsSync(path.join(root, 'docs/runbooks/gr7-p180-lockfile-approval-and-build.md'))],
  ['P180 phase detail exists', fs.existsSync(path.join(root, 'docs/phase-details/P180-GR7-LOCKFILE-APPROVAL-AND-BUILD-VERIFICATION.md'))],
  ['P180 reports exist', ['P180-DELIVERY-REPORT.md','P180-IMPLEMENTATION-CHECKLIST.md','P180-VERIFICATION-REPORT.md'].every(x => fs.existsSync(path.join(root,x)))],
  ['P179 build readiness retained', fs.existsSync(path.join(root, 'scripts/p179-workspace-build-readiness.mjs'))],
  ['P179 controlled build runner retained', fs.existsSync(path.join(root, 'scripts/p179-run-workspace-builds.mjs'))],
  ['pinned package manager retained', JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).packageManager === 'pnpm@10.0.0'],
  ['lockfile not fabricated', !fs.existsSync(path.join(root,'pnpm-lock.yaml'))],
  ['root checksum manifest exists', fs.existsSync(path.join(root,'SHA256SUMS.txt'))],
  ['GR-07 checksum manifest exists', fs.existsSync(path.join(root,'SHA256SUMS-GR7.txt'))],
  ['master gap register exists', fs.existsSync(path.join(root,'docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md'))],
  ['phase tracker exists', fs.existsSync(path.join(root,'docs/roadmap/PHASE-TRACKER.md'))],
  ['master roadmap exists', fs.existsSync(path.join(root,'docs/roadmap/MASTER-ROADMAP.md'))],
];
let failed = 0;
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed++; }
console.log(`P180 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed ? 1 : 0);

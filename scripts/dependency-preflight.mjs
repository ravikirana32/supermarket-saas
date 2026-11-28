import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const failures = [];
const rootPackage = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const workspace = await readFile(join(root, 'pnpm-workspace.yaml'), 'utf8');

if (rootPackage.packageManager !== 'pnpm@10.0.0') {
  failures.push(`Expected packageManager to be pnpm@10.0.0; found ${rootPackage.packageManager ?? 'missing'}`);
}
if (!workspace.includes("- 'apps/*'") || !workspace.includes("- 'backend/*'")) {
  failures.push('pnpm-workspace.yaml must include apps/* and backend/*');
}

for (const relative of [
  'apps/customer-mobile/package.json',
  'apps/pos-desktop/package.json',
  'apps/storefront/package.json',
  'apps/superadmin/package.json',
  'backend/api/package.json'
]) {
  try {
    const manifest = JSON.parse(await readFile(join(root, relative), 'utf8'));
    if (!manifest.name) failures.push(`${relative}: package name is required`);
    if (!manifest.scripts || Object.keys(manifest.scripts).length === 0) failures.push(`${relative}: package scripts are missing`);
  } catch (error) {
    failures.push(`${relative}: ${error.message}`);
  }
}

try {
  await access(join(root, 'pnpm-lock.yaml'));
} catch {
  failures.push('pnpm-lock.yaml is missing. Generate it with pnpm 10.0.0 and commit it before CI dependency installation.');
}

if (failures.length) {
  console.error('FAIL dependency preflight');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('PASS dependency preflight: exact pnpm version, workspace manifests and committed lockfile are present');
}

import fs from 'node:fs';
import path from 'node:path';
const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/validate-brand-config.mjs <tenant-brand.json>'); process.exit(2); }
const absolute = path.resolve(process.cwd(), file);
const config = JSON.parse(fs.readFileSync(absolute, 'utf8'));
const b = config.brand || {};
const errors = [];
if (!(config.tenantSlug || b.tenantSlug)) errors.push('Missing tenantSlug');
for (const key of ['name','slug','scheme','androidPackage','iosBundleIdentifier','primaryColor','headerColor','accentColor']) if (!b[key]) errors.push(`Missing brand.${key}`);
const identifier = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
for (const key of ['androidPackage','iosBundleIdentifier']) if (b[key] && !identifier.test(b[key])) errors.push(`brand.${key} must be a reverse-DNS identifier`);
for (const key of ['primaryColor','headerColor','accentColor']) if (b[key] && !/^#[0-9A-Fa-f]{6}$/.test(b[key])) errors.push(`brand.${key} must be a six-digit hex color`);
for (const key of ['iconPath','splashPath']) if (b[key] && !fs.existsSync(path.resolve(path.dirname(absolute), b[key]))) errors.push(`brand.${key} asset not found: ${b[key]}`);
if (errors.length) { console.error(errors.map(x=>`- ${x}`).join('\n')); process.exit(1); }
console.log(`Brand config valid: ${config.tenantSlug || b.tenantSlug} / ${b.name}`);
console.log('App identifiers must be unique and should be treated as immutable after store publication.');

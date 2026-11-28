import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [file, profile = 'preview'] = process.argv.slice(2);
if (!file || !['development', 'preview', 'production'].includes(profile)) {
  console.error('Usage: node scripts/build-tenant.mjs <tenant-brand.json> <development|preview|production>');
  process.exit(2);
}
const configPath = path.resolve(process.cwd(), file);
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const b = config.brand || {};
const env = {
  ...process.env,
  EXPO_PUBLIC_TENANT_SLUG: config.tenantSlug || b.tenantSlug || '',
  EXPO_PUBLIC_BRAND_NAME: b.name || 'Market',
  EXPO_PUBLIC_BRAND_PRIMARY_COLOR: b.primaryColor || '#176B45',
  EXPO_PUBLIC_BRAND_HEADER_COLOR: b.headerColor || '#142D24',
  EXPO_PUBLIC_BRAND_ACCENT_COLOR: b.accentColor || '#E8F2EB',
  BRAND_APP_LINK_DOMAIN: b.appLinkDomain || '',
  EXPO_PUBLIC_BRAND_SUPPORT_URL: b.supportUrl || '',
  EXPO_PUBLIC_BRAND_PRIVACY_URL: b.privacyUrl || '',
  BRAND_NAME: b.name || 'Supermarket Marketplace',
  BRAND_SLUG: b.slug || 'supermarket-marketplace',
  BRAND_SCHEME: b.scheme || b.slug || 'supermarket-marketplace',
  BRAND_ANDROID_PACKAGE: b.androidPackage || 'com.supermarket.marketplace',
  BRAND_IOS_BUNDLE_ID: b.iosBundleIdentifier || 'com.supermarket.marketplace',
  BRAND_PRIMARY_COLOR: b.primaryColor || '#176B45',
  BRAND_HEADER_COLOR: b.headerColor || '#142D24',
  BRAND_ACCENT_COLOR: b.accentColor || '#E8F2EB',
  BRAND_APP_LINK_DOMAIN: b.appLinkDomain || '',
};
if (b.iconPath) env.BRAND_ICON_PATH = path.resolve(path.dirname(configPath), b.iconPath);
if (b.splashPath) env.BRAND_SPLASH_PATH = path.resolve(path.dirname(configPath), b.splashPath);
const result = spawnSync('eas', ['build', '--platform', 'all', '--profile', profile], { stdio: 'inherit', env });
if (result.error) { console.error(result.error.message); process.exit(1); }
process.exit(result.status ?? 1);

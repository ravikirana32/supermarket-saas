const fs = require('node:fs');
const path = require('node:path');

const env = process.env;
const brandName = (env.BRAND_NAME || 'Supermarket Marketplace').trim();
const slug = (env.BRAND_SLUG || 'supermarket-marketplace').trim().toLowerCase();
const scheme = (env.BRAND_SCHEME || slug).trim().toLowerCase();
const androidPackage = (env.BRAND_ANDROID_PACKAGE || 'com.supermarket.marketplace').trim();
const iosBundleIdentifier = (env.BRAND_IOS_BUNDLE_ID || 'com.supermarket.marketplace').trim();
const primaryColor = env.BRAND_PRIMARY_COLOR || '#176B45';
const accentColor = env.BRAND_ACCENT_COLOR || '#E8F2EB';
const appLinkDomain = (env.BRAND_APP_LINK_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
const icon = env.BRAND_ICON_PATH;
const splash = env.BRAND_SPLASH_PATH;
const resolveAsset = (value) => {
  if (!value) return undefined;
  const absolute = path.resolve(process.cwd(), value);
  if (!fs.existsSync(absolute)) throw new Error(`Brand asset does not exist: ${absolute}`);
  return absolute;
};

module.exports = ({ config }) => ({
  ...config,
  name: brandName,
  slug,
  scheme,
  version: env.BRAND_APP_VERSION || '0.23.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: resolveAsset(icon) || config.icon,
  splash: splash ? { image: resolveAsset(splash), resizeMode: 'contain', backgroundColor: env.BRAND_SPLASH_BACKGROUND || '#FFFFFF' } : config.splash,
  ios: { ...config.ios, supportsTablet: true, bundleIdentifier: iosBundleIdentifier, ...(appLinkDomain ? { associatedDomains: [`applinks:${appLinkDomain}`] } : {}) },
  android: { ...config.android, package: androidPackage, ...(appLinkDomain ? { intentFilters: [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: appLinkDomain, pathPrefix: '/' }], category: ['BROWSABLE', 'DEFAULT'] }] } : {}) },
  plugins: ['expo-secure-store'],
  extra: {
    ...config.extra,
    branding: {
      tenantSlug: env.EXPO_PUBLIC_TENANT_SLUG || '',
      brandName,
      primaryColor,
      accentColor,
      supportUrl: env.EXPO_PUBLIC_BRAND_SUPPORT_URL || '',
      privacyUrl: env.EXPO_PUBLIC_BRAND_PRIVACY_URL || '',
    },
  },
});

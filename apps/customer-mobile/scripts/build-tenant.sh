#!/usr/bin/env sh
set -eu
if [ "$#" -lt 2 ]; then
  echo "Usage: ./scripts/build-tenant.sh <tenant-brand.json> <development|preview|production>" >&2
  exit 2
fi
CONFIG="$1"
PROFILE="$2"
node scripts/validate-brand-config.mjs "$CONFIG"
# Read the JSON without introducing a runtime dependency; Node exports only public branding metadata.
eval "$(node -e '
const c=require(process.argv[1]); const b=c.brand||{};
const pairs={EXPO_PUBLIC_TENANT_SLUG:c.tenantSlug||b.tenantSlug,BRAND_NAME:b.name,BRAND_SLUG:b.slug,BRAND_SCHEME:b.scheme,BRAND_ANDROID_PACKAGE:b.androidPackage,BRAND_IOS_BUNDLE_ID:b.iosBundleIdentifier,BRAND_PRIMARY_COLOR:b.primaryColor,BRAND_HEADER_COLOR:b.headerColor,BRAND_ACCENT_COLOR:b.accentColor,EXPO_PUBLIC_BRAND_SUPPORT_URL:b.supportUrl,EXPO_PUBLIC_BRAND_PRIVACY_URL:b.privacyUrl,BRAND_ICON_PATH:b.iconPath,BRAND_SPLASH_PATH:b.splashPath};
for(const [k,v] of Object.entries(pairs)){if(v!==undefined&&v!==null)console.log(`export ${k}=${JSON.stringify(String(v))}`)}
' "$(pwd)/$CONFIG")"
export EXPO_PUBLIC_BRAND_NAME="$BRAND_NAME"
export EXPO_PUBLIC_BRAND_PRIMARY_COLOR="$BRAND_PRIMARY_COLOR"
export EXPO_PUBLIC_BRAND_HEADER_COLOR="$BRAND_HEADER_COLOR"
export EXPO_PUBLIC_BRAND_ACCENT_COLOR="$BRAND_ACCENT_COLOR"
exec eas build --platform all --profile "$PROFILE"

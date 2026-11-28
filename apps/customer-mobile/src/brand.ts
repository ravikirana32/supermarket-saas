/** Build-time tenant brand values. Never place API keys or credentials here. */
export const BRAND = {
  name: process.env.EXPO_PUBLIC_BRAND_NAME || 'Market',
  primaryColor: process.env.EXPO_PUBLIC_BRAND_PRIMARY_COLOR || '#176B45',
  headerColor: process.env.EXPO_PUBLIC_BRAND_HEADER_COLOR || '#142D24',
  accentColor: process.env.EXPO_PUBLIC_BRAND_ACCENT_COLOR || '#E8F2EB',
  tenantSlug: process.env.EXPO_PUBLIC_TENANT_SLUG || '',
  supportUrl: process.env.EXPO_PUBLIC_BRAND_SUPPORT_URL || '',
  privacyUrl: process.env.EXPO_PUBLIC_BRAND_PRIVACY_URL || '',
} as const;

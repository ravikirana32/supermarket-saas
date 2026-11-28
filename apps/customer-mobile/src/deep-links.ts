export type StoreDeepLink = { tenantSlug: string; storeSlug: string; storeCode?: string };

/** Parses only the app's documented store route; unknown URLs are ignored. */
export function parseStoreDeepLink(input: string): StoreDeepLink | null {
  try {
    const url = new URL(input);
    const parts = url.pathname.split('/').filter(Boolean);
    const schemeRoute = url.protocol !== 'https:' && url.protocol !== 'http:';
    const route = schemeRoute && url.hostname === 'store' ? parts : parts[0] === 'store' ? parts.slice(1) : [];
    if (route.length < 2 || route.length > 3) return null;
    const [tenantSlug, storeSlug, storeCode] = route;
    if (![tenantSlug, storeSlug].every((v) => /^[a-z0-9][a-z0-9-]{0,62}$/i.test(v))) return null;
    if (storeCode && !/^[a-z0-9][a-z0-9_-]{0,31}$/i.test(storeCode)) return null;
    return { tenantSlug, storeSlug, ...(storeCode ? { storeCode } : {}) };
  } catch { return null; }
}

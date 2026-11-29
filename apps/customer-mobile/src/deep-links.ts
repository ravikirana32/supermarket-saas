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

export type PaymentReturnLink = { paymentId: string; orderId: string };

/** Parses only a payment return carrying both server-issued UUID identifiers. */
export function parsePaymentReturnLink(input: string): PaymentReturnLink | null {
  try {
    const url = new URL(input);
    const paymentId = url.searchParams.get('payment_id') ?? '';
    const orderId = url.searchParams.get('order_id') ?? '';
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuid.test(paymentId) || !uuid.test(orderId)) return null;
    return { paymentId, orderId };
  } catch { return null; }
}

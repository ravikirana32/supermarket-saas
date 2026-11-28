/** Deterministic notification retry/fallback policy shared by the outbox worker and probes. */
export function classifyNotificationFailure({ httpStatus = null, networkFailure = false } = {}) {
  if (networkFailure || httpStatus === null) return 'transient';
  if ([401, 403, 408, 409, 425, 429].includes(Number(httpStatus)) || Number(httpStatus) >= 500) return 'transient';
  if (Number(httpStatus) >= 400 && Number(httpStatus) < 500) return 'permanent';
  return 'transient';
}

export function eligibleNotificationFallback({ failureClass, providerStatus = 'pending', sourceChannel, fallbackChannel, fallbackDestination, fallbackVerifiedAt, alreadyDispatched = false }) {
  if (failureClass !== 'permanent' || alreadyDispatched || !fallbackVerifiedAt || !fallbackDestination) return false;
  if (['complained', 'delivered'].includes(providerStatus)) return false;
  if (!['email', 'sms'].includes(sourceChannel) || !['email', 'sms'].includes(fallbackChannel)) return false;
  return sourceChannel !== fallbackChannel;
}

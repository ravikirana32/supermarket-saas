export type NotificationFailureClass = 'transient' | 'permanent';
export function classifyNotificationFailure(input?: { httpStatus?: number | null; networkFailure?: boolean }): NotificationFailureClass;
export function eligibleNotificationFallback(input: {
  failureClass: NotificationFailureClass | null;
  providerStatus?: string;
  sourceChannel: string;
  fallbackChannel: string | null;
  fallbackDestination: string | null;
  fallbackVerifiedAt: string | Date | null;
  alreadyDispatched?: boolean;
}): boolean;

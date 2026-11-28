export type AlertSeverity = 'warning' | 'critical';
export type AlertAssignmentEvent = 'assigned' | 'reassigned' | 'handover';
export function assignmentEvent(previousOwner: string | null, nextOwner: string, handover: boolean): AlertAssignmentEvent {
 if (handover && previousOwner && previousOwner !== nextOwner) return 'handover';
 return previousOwner && previousOwner !== nextOwner ? 'reassigned' : 'assigned';
}
export function canAssignAlert(input: {resolved: boolean; targetActive: boolean; targetHasDeliveryPermission: boolean}): boolean {
 return !input.resolved && input.targetActive && input.targetHasDeliveryPermission;
}
export function routingRuleValid(severity: string, roleCode: string): boolean {
 return (severity === 'warning' || severity === 'critical') && /^[a-z][a-z0-9_.-]{1,99}$/.test(roleCode);
}
export function unassignedAttention(status: string, ownerUserId: string | null): boolean {
 return status !== 'resolved' && ownerUserId === null;
}
